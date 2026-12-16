import type { Database } from '../../types/database'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { daysBetweenYmd } from './billedExpectedPay'
import { NOTICE_CLOSING_DAYS, NOTICE_DUE_DAYS } from './forecastWorkMonths'
import { filingDeadlineForMonth } from './lienDeadlines'
import { ownerKind } from './ownerConfirm'
import { lienChipSigned, lienFieldsHash, signatureColumnsOf } from './lienNoticeSignature'

/**
 * The Lien desk (pure kernel): the queue of § 53.056 notices the law says
 * are due per unpaid work month on sub jobs, and where each job sits in it.
 *
 * "Due" is derived — the `list_lien_notice_months()` RPC hands back every
 * (sub job, approved work month) with money open inside the lead window; a
 * `job_lien_desk_items` row exists only from `drafted` on. This kernel folds
 * the two into one entry per job with a pile, a severity, the months a
 * notice would name, and the reason a leader is being asked (or not).
 */

/**
 * Where a job's lien month came from: approved clock sessions, a last day of work set by hand (v2.4676), or, for a job
 * with neither, a stand-in: the month of a sent, unpaid bill (v2.7224, `lienBillMonths.ts`), else the month the job was
 * created (v2.3747).
 */
export type LienMonthSource = 'hours' | 'job_created' | 'hand' | 'bill'

/** A row from any of the four lien readers whose month is the job's creation month. Absent on an older RPC = hours. */
export function monthFromCreation(r: { month_source?: LienMonthSource | string | null }): boolean {
  return r.month_source === 'job_created'
}

/** A row whose month came from a sent, unpaid bill: the job has no approved hours and no day set by hand (v2.7224). */
export function monthFromBill(r: { month_source?: LienMonthSource | string | null }): boolean {
  return r.month_source === 'bill'
}

/**
 * A row whose month is a stand-in, from a bill or from the job's creation: nobody clocked on the job and nobody set its
 * last day. The flags named `fromCreation` since v2.3747 carry this, and `fromBill` beside each says which it is.
 */
export function monthIsStandIn(r: { month_source?: LienMonthSource | string | null }): boolean {
  return monthFromCreation(r) || monthFromBill(r)
}

/** The month came from the last day of work set by hand on the job (v2.4676). */
export function monthSetByHand(r: { month_source?: LienMonthSource | string | null }): boolean {
  return r.month_source === 'hand'
}

/** The line under a month dated from the job's creation — one wording on every surface (v2.3747). */
export const DATED_FROM_CREATION_WORDS = 'dated from the job’s creation · no clock hours'

export type LienNoticeMonthRow = {
  job_id: string
  /** 'YYYY-MM' */
  work_month: string
  approved_hours: number
  /** 'YYYY-MM-DD' — the statutory deadline, weekend-rolled. */
  deadline: string
  /** A live notice on the job already names this month. */
  noticed: boolean
  open_balance: number
  customer_id: string | null
  gc_customer_id: string | null
  property_kind: string
  /** An owner of record with a mailing address is on file (job override or property record). */
  has_owner: boolean
  desk_item_id: string | null
  desk_status: string | null
  desk_months: string[] | null
  /** 'hours' from approved sessions; 'hand' from a day set by hand; with neither, 'bill' from a sent, unpaid bill (v2.7224) or 'job_created' from the creation month (v2.3747). Absent on an older RPC. */
  month_source?: LienMonthSource | null
}

export type LienDeskItemRow = Database['public']['Tables']['job_lien_desk_items']['Row']

export type LienNoticePolicy = 'ask' | 'send' | 'hold'

export const LIEN_NOTICE_POLICIES: ReadonlyArray<{ key: LienNoticePolicy; label: string; hint: string }> = [
  { key: 'ask', label: 'Ask me each time', hint: 'Every notice for this GC comes to you before it goes out.' },
  { key: 'send', label: 'Send notices without asking', hint: 'From the second notice on — the first one to a GC always comes to you. The office sends on schedule; you see each send in your FYI list.' },
  { key: 'hold', label: "Hold — I'll call first", hint: 'Every month parks until you say so; the desk re-asks three days before each deadline.' },
]

export function parseLienNoticePolicy(v: unknown): LienNoticePolicy {
  return v === 'send' || v === 'hold' ? v : 'ask'
}

export type LienDeskPile = 'needs_owner' | 'to_draft' | 'awaiting' | 'ready' | 'printed' | 'held' | 'sent' | 'missed'

/**
 * What an empty, narrowed pile says (v2.4854): the pile by name, in the words of
 * what is no longer there, and how many notices the other piles hold — so a
 * leader who approved the last one is not left with "Nothing in this pile."
 */
export function lienEmptyPileWords(pile: LienDeskPile, onOtherPiles: number): { head: string; rest: string } {
  const head: Record<LienDeskPile, string> = {
    needs_owner: 'Every notice has its owner of record.',
    to_draft: 'Nothing is left to send for approval.',
    awaiting: 'Nothing is waiting for approval.',
    ready: 'Nothing approved is waiting to print.',
    printed: 'Nothing printed is waiting on its mail numbers.',
    held: 'Nothing is held.',
    sent: 'Nothing went out in the last 30 days.',
    missed: 'No window was missed.',
  }
  const rest = onOtherPiles > 0 ? `${onOtherPiles} ${onOtherPiles === 1 ? 'notice is' : 'notices are'} on the other piles.` : 'The other piles are empty too.'
  return { head: head[pile], rest }
}

export const LIEN_DESK_PILES: ReadonlyArray<{ key: LienDeskPile; label: string }> = [
  { key: 'needs_owner', label: 'Needs the owner' },
  // *To send for Master approval* since v2.7434 (*To send* since v2.7327): the office sends the paper to the leader, who approves it; the key stays `to_draft`.
  { key: 'to_draft', label: 'To send for Master approval' },
  { key: 'awaiting', label: 'Awaiting Master approval' },
  { key: 'ready', label: 'Approved · to print' },
  { key: 'printed', label: 'Approved · to mail' },
  { key: 'held', label: 'Held' },
  { key: 'sent', label: 'Sent · 30d' },
  { key: 'missed', label: 'Missed' },
]

export type LienDeskSeverity = 'red' | 'amber' | 'quiet'

export type LienDeskMonth = {
  key: string
  approvedHours: number
  deadline: string
  /** Whole days from today to the deadline (negative once past). */
  daysLeft: number
  noticed: boolean
  /** The month is a stand-in: the job has no approved hours and no day set by hand (v2.3747). From a bill when `fromBill`, else from the job's creation. */
  fromCreation: boolean
  /** The stand-in month came from a sent, unpaid bill (v2.7224). */
  fromBill?: boolean
  /** The month is the last day of work set by hand (v2.4676). */
  byHand?: boolean
}

export type LienDeskEntry = {
  jobId: string
  customerId: string | null
  gcCustomerId: string | null
  openBalance: number
  hasOwner: boolean
  propertyKind: string
  /** Every month the RPC returned for the job, chronological. */
  months: LienDeskMonth[]
  /** The job has no approved clock hours and no day set by hand: its months are stand-ins (v2.3747), from its bills when `datedFromBill`, else its creation month. */
  datedFromCreation: boolean
  /** Those stand-in months came from the job's sent, unpaid bills (v2.7224). */
  datedFromBill?: boolean
  /** The job's last month is the day set by hand (v2.4676). */
  datedByHand?: boolean
  /** Unnoticed months whose window is still open — what a new notice would name. */
  dueMonths: string[]
  /** Unnoticed months whose window closed — the RPC keeps one a week, or until someone records it if nothing has been (v2.3680). */
  missedMonths: string[]
  /** Of those, the ones nobody has recorded — no skip, no noted miss (v2.3679). These are the silent losses the Dashboard names. */
  missedUnrecorded: string[]
  /**
   * The last day the § 53.052 affidavit can be filed on the job (v2.7273, punch list #335, row 4): the affidavit windows'
   * day when they list the job, else the filing deadline for the entry's last month under the job's property kind;
   * null with no months. A closed notice window is a lien lost only once this day has passed too — while it is ahead a
   * late notice can still go and the affidavit follow it (v2.4708, the clock's `late_notice`).
   */
  affidavitDay: string | null
  /** Whole days from today to `affidavitDay` (negative once past); null when unknown. */
  affidavitDaysLeft: number | null
  /** Earliest open deadline among `dueMonths` (or the item's months), null when none. */
  earliestDeadline: string | null
  daysLeft: number | null
  severity: LienDeskSeverity
  item: LienDeskItemRow | null
  /**
   * The latest notice sent inside LIEN_DESK_SENT_DAYS, on whatever pile the row sits (v2.6624, punch list #248): the Sent
   * pile's own `item`, and the sent facts a To draft row with new months due still carries — its row's *sent Oct 14*, the
   * letter-two chip, the courtesy's and the attorney's letter's doors on its footer. Null when nothing went inside the window.
   */
  sentItem?: LienDeskItemRow | null
  policy: LienNoticePolicy
  pile: LienDeskPile
}

export type LienDeskQueue = {
  entries: LienDeskEntry[]
  piles: Record<LienDeskPile, LienDeskEntry[]>
  counts: Record<LienDeskPile, number>
}

/** How far ahead the desk looks (certified mail and the owner lookup take days). */
export const LIEN_DESK_LEAD_DAYS = 30
/** Sent items stay listed this long. */
export const LIEN_DESK_SENT_DAYS = 30
/** A held item re-asks this many days before the earliest deadline. */
export const LIEN_DESK_HOLD_REASK_DAYS = 3

const EMPTY_PILES = (): Record<LienDeskPile, LienDeskEntry[]> => ({
  needs_owner: [],
  to_draft: [],
  awaiting: [],
  ready: [],
  printed: [],
  held: [],
  sent: [],
  missed: [],
})

export function severityForDaysLeft(daysLeft: number | null): LienDeskSeverity {
  if (daysLeft == null) return 'quiet'
  if (daysLeft <= NOTICE_DUE_DAYS) return 'red'
  if (daysLeft <= NOTICE_CLOSING_DAYS) return 'amber'
  return 'quiet'
}

function ymdShift(ymd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd)
  if (!m) return ymd
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) + days * 86_400_000).toISOString().slice(0, 10)
}

function itemIsLive(item: LienDeskItemRow): boolean {
  return item.voided_at == null && item.status !== 'sent' && item.status !== 'missed'
}

function pileForItem(item: LienDeskItemRow, hasOwner: boolean): LienDeskPile {
  switch (item.status) {
    case 'awaiting_approval':
      return 'awaiting'
    case 'approved':
      // Printed but not yet recorded (v2.4119): the envelopes are stuffed or in the mail, the numbers not yet on record.
      return (item as { printed_at?: string | null }).printed_at ? 'printed' : 'ready'
    case 'held':
      return 'held'
    case 'sent':
      return 'sent'
    case 'missed':
      return 'missed'
    default:
      return hasOwner ? 'to_draft' : 'needs_owner'
  }
}

/**
 * The job row's own facts (v2.6376): what an entry falls back on when the RPC has no month row for the job —
 * its links, and (v2.6380) what its sent bills still owe, `lienBilledOpen` on the client, the RPC's own rule.
 */
export type LienDeskQueueJob = { customer_id?: string | null; gc_customer_id?: string | null; billed_open?: number | null }

/**
 * Fold the RPC rows and the stored items into one entry per job. Jobs whose
 * every month is already noticed and that have no live item are left out —
 * nothing to do. `items` may include sent rows: those stay for
 * LIEN_DESK_SENT_DAYS after `sent_at` — on the Sent pile while nothing is due, else as
 * `sentItem` on the drafting row (v2.6624).
 *
 * `jobs` (v2.6376): the jobs' own rows by id. A job the RPC no longer lists — every
 * window closed more than a week ago, nothing billed, or the balance paid — stays on
 * the desk through its sent item alone, with no month row to read; its GC and its
 * customer then come from the job row, so the gates never say *No GC on the job*
 * about a job that has one (job 890, 2026-11-02), and its money is what the job's
 * sent bills still owe (`billed_open`, v2.6380), so the row never reads $0 beside
 * *letter two overdue* and gate 5 never says *Nothing billed* over a sent bill. A
 * month row still wins.
 *
 * `affidavitDayByJob` (v2.7273): the § 53.052 day per job as the affidavit windows read it
 * (`list_lien_affidavit_windows`, the job's true last month). A job they do not list — its
 * day more than the lead window ahead, or more than a week past — takes the filing deadline
 * of the entry's last month under the job's kind, the same rule a month later. Absent, every
 * entry takes that rule.
 */
export function buildLienDeskQueue(
  rows: ReadonlyArray<LienNoticeMonthRow>,
  items: ReadonlyArray<LienDeskItemRow>,
  policyByCustomer: Readonly<Record<string, LienNoticePolicy>>,
  todayYmd: string,
  jobs?: Readonly<Record<string, LienDeskQueueJob | undefined>>,
  affidavitDayByJob?: Readonly<Record<string, string | null | undefined>>,
): LienDeskQueue {
  const byJob = new Map<string, LienNoticeMonthRow[]>()
  for (const r of rows) {
    const list = byJob.get(r.job_id) ?? []
    list.push(r)
    byJob.set(r.job_id, list)
  }
  const itemByJob = new Map<string, LienDeskItemRow>()
  const sentByJob = new Map<string, LienDeskItemRow>()
  for (const it of items) {
    if (it.kind !== 'notice_53_056' || it.voided_at) continue
    if (itemIsLive(it)) {
      const prev = itemByJob.get(it.job_id)
      if (!prev || it.created_at > prev.created_at) itemByJob.set(it.job_id, it)
    } else if (it.status === 'sent' && it.sent_at) {
      const age = daysBetweenYmd(calendarYmdInAppTzFromIso(it.sent_at), todayYmd) ?? 0
      if (age <= LIEN_DESK_SENT_DAYS) {
        const prev = sentByJob.get(it.job_id)
        if (!prev || it.sent_at > (prev.sent_at ?? '')) sentByJob.set(it.job_id, it)
      }
    }
  }
  // A closed window someone recorded — a skip, or a noted miss (v2.3679) — is no longer silent.
  const recordedClosedByJob = new Map<string, Set<string>>()
  for (const it of items) {
    if (it.kind !== 'notice_53_056' || it.voided_at || it.status !== 'missed') continue
    const set = recordedClosedByJob.get(it.job_id) ?? new Set<string>()
    for (const m of it.months) set.add(m)
    recordedClosedByJob.set(it.job_id, set)
  }
  const entries: LienDeskEntry[] = []
  const jobIds = new Set<string>([...byJob.keys(), ...itemByJob.keys(), ...sentByJob.keys()])
  for (const jobId of jobIds) {
    const jobRows = (byJob.get(jobId) ?? []).slice().sort((a, b) => (a.work_month < b.work_month ? -1 : 1))
    const first = jobRows[0]
    const months: LienDeskMonth[] = jobRows.map((r) => ({
      key: r.work_month,
      approvedHours: Number(r.approved_hours) || 0,
      deadline: r.deadline,
      daysLeft: daysBetweenYmd(todayYmd, r.deadline) ?? 0,
      noticed: r.noticed,
      fromCreation: monthIsStandIn(r),
      ...(monthFromBill(r) ? { fromBill: true } : {}),
      byHand: monthSetByHand(r),
    }))
    const dueMonths = months.filter((m) => !m.noticed && m.daysLeft >= 0).map((m) => m.key)
    const missedMonths = months.filter((m) => !m.noticed && m.daysLeft < 0).map((m) => m.key)
    const missedUnrecorded = missedMonths.filter((m) => !recordedClosedByJob.get(jobId)?.has(m))
    const live = itemByJob.get(jobId) ?? null
    const sentItem = sentByJob.get(jobId) ?? null
    const hasOwner = first?.has_owner ?? false
    const job = jobs?.[jobId]
    const customerId = first?.customer_id ?? job?.customer_id ?? null
    const gcCustomerId = first?.gc_customer_id ?? job?.gc_customer_id ?? null
    const policy = parseLienNoticePolicy(gcCustomerId ? policyByCustomer[gcCustomerId] : undefined)
    // The deadline the entry is judged by: the item's months when it has
    // them (a draft names its months), else what a new notice would name.
    const named = live && live.months.length > 0 ? live.months : dueMonths
    // A closed month the notice still names (a late one for the affidavit) does not judge the row while a named month is
    // open (v2.7441, job 804 on 2026-11-16: Jul + Aug + Sep read *window closed* by July's Oct 15 on August's last day).
    const namedMonths = months.filter((m) => named.includes(m.key))
    const openNamed = namedMonths.filter((m) => m.daysLeft >= 0)
    const deadlines = (openNamed.length > 0 ? openNamed : namedMonths).map((m) => m.deadline)
    const earliestDeadline = deadlines.length ? deadlines.slice().sort()[0]! : null
    const daysLeft = earliestDeadline ? daysBetweenYmd(todayYmd, earliestDeadline) : null
    // The affidavit's day (v2.7273): the affidavit windows' when they list the job, else the last month's filing deadline.
    const lastMonthKey = months[months.length - 1]?.key ?? null
    const affidavitDay: string | null = affidavitDayByJob?.[jobId] ?? (lastMonthKey ? filingDeadlineForMonth(lastMonthKey, first?.property_kind ?? '') || null : null)
    const affidavitDaysLeft = affidavitDay ? daysBetweenYmd(todayYmd, affidavitDay) : null
    // Months due outrank a notice that went (v2.6624, punch list #248): a sent notice's thirty days used to hide the next
    // months to draft — job 650 on 2026-11-02, Aug + Sep due in 14 days, sat in Sent with letter two's doors and no draft door
    // until the sent item aged out three days before Aug's window closed. A month's notice is a statutory deadline; the
    // courtesy and the attorney's letter ride on the To draft row through `sentItem`.
    let pile: LienDeskPile
    if (live) pile = pileForItem(live, hasOwner)
    else if (dueMonths.length > 0) pile = hasOwner ? 'to_draft' : 'needs_owner'
    else if (sentItem) pile = 'sent'
    else if (missedMonths.length > 0) pile = 'missed'
    else continue
    // `item` is the live one, else the sent one on the Sent pile alone: a drafting row's readers expect a draft or nothing,
    // so a To draft row with a sent notice starts its new notice from the job and keeps the sent facts on `sentItem`.
    const item = live ?? (pile === 'sent' ? sentItem : null)
    entries.push({
      jobId,
      customerId,
      gcCustomerId,
      openBalance: Number(first?.open_balance ?? job?.billed_open ?? 0) || 0,
      hasOwner,
      propertyKind: first?.property_kind ?? '',
      months,
      datedFromCreation: months.length > 0 && months.every((m) => m.fromCreation),
      datedFromBill: months.length > 0 && months.every((m) => m.fromBill === true),
      datedByHand: months.length > 0 && Boolean(months[months.length - 1]?.byHand),
      dueMonths,
      missedMonths,
      missedUnrecorded,
      affidavitDay,
      affidavitDaysLeft,
      earliestDeadline,
      daysLeft,
      severity: pile === 'sent' ? 'quiet' : severityForDaysLeft(daysLeft),
      item,
      sentItem,
      policy,
      pile,
    })
  }
  entries.sort((a, b) => {
    const ad = a.earliestDeadline ?? '9999'
    const bd = b.earliestDeadline ?? '9999'
    if (ad !== bd) return ad < bd ? -1 : 1
    return b.openBalance - a.openBalance
  })
  const piles = EMPTY_PILES()
  for (const e of entries) piles[e.pile].push(e)
  const counts = Object.fromEntries(Object.entries(piles).map(([k, v]) => [k, v.length])) as Record<LienDeskPile, number>
  // Missed is a lens, not only a pile (v2.3679): a job with open months and a closed one sits in To draft, and the count still names it.
  counts.missed = entries.filter((e) => e.pile === 'missed' || e.missedMonths.length > 0).length
  return { entries, piles, counts }
}

// ---------- who may do what (v2.3470: one home; the desk and the affidavit pane read these) ----------

/** The leader: approves, holds, sets a standing rule. */
export function isLienLeader(role: string | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician'
}
/** The office: drafts, sends for approval, skips, runs. A master is office too. */
export function isLienOffice(role: string | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician' || role === 'assistant' || role === 'controller'
}
/** Records the leader's spoken word. Deliberately not the master — he clicks Approve instead. */
export function canSendLienOnWord(role: string | null | undefined): boolean {
  return role === 'dev' || role === 'assistant' || role === 'controller'
}

// ---------- the leader's decision ----------

export type LienAskReason = 'no_rule' | 'first_notice' | 'promise_live' | 'held_before' | 'claim_by_hand'

export const LIEN_ASK_REASON_LABELS: Record<LienAskReason, string> = {
  no_rule: 'no standing rule for this GC yet',
  first_notice: "first notice we've sent this GC",
  promise_live: 'they promised a payment date',
  held_before: 'you held this GC before',
  claim_by_hand: 'the claim is set by hand (v2.3682) — over the balance, or carried and not looked at since the last notice',
}

export type LienSubmitOutcome =
  | { status: 'approved'; approval_mode: 'rule' }
  | { status: 'awaiting_approval'; reason: LienAskReason }
  | { status: 'held'; hold_reason: 'rule'; hold_until: string }

/**
 * A "send" rule waits on a first notice (v2.3469): the rule only takes effect
 * once a notice to that GC has actually gone out and been recorded — the
 * office has then proved the owner, the addresses and the GC's copy on real
 * mail. Until then the desk asks the leader, naming the first notice as why.
 */
export function ruleWaitsOnFirstNotice(policy: LienNoticePolicy, gcHasPriorNotice: boolean): boolean {
  return policy === 'send' && !gcHasPriorNotice
}

/**
 * What submitting a draft does, given the GC's standing rule. A live promise
 * always comes back to the leader, even under "send" — the decision is
 * "paper, or their word"; so does the first notice we have ever sent the GC
 * (`ruleWaitsOnFirstNotice`). "hold" parks it with a re-ask date.
 */
export function submitOutcome(
  entry: Pick<LienDeskEntry, 'policy' | 'earliestDeadline'>,
  ctx: { promiseYmd: string | null; gcHasPriorNotice: boolean; gcHeldBefore: boolean },
  todayYmd: string,
): LienSubmitOutcome {
  if (entry.policy === 'hold') {
    return { status: 'held', hold_reason: 'rule', hold_until: holdUntilFor('call_first', entry.earliestDeadline, null, todayYmd) }
  }
  if (ctx.promiseYmd) return { status: 'awaiting_approval', reason: 'promise_live' }
  if (ruleWaitsOnFirstNotice(entry.policy, ctx.gcHasPriorNotice)) return { status: 'awaiting_approval', reason: 'first_notice' }
  if (entry.policy === 'send') return { status: 'approved', approval_mode: 'rule' }
  if (ctx.gcHeldBefore) return { status: 'awaiting_approval', reason: 'held_before' }
  if (!ctx.gcHasPriorNotice) return { status: 'awaiting_approval', reason: 'first_notice' }
  return { status: 'awaiting_approval', reason: 'no_rule' }
}

/**
 * When a held item comes back: on the promise date (if it lands before the
 * re-ask point), else LIEN_DESK_HOLD_REASK_DAYS before the earliest deadline,
 * never earlier than today.
 */
export function holdUntilFor(
  reason: 'promised' | 'call_first' | 'rule',
  earliestDeadline: string | null,
  promiseYmd: string | null,
  todayYmd: string,
): string {
  const reask = earliestDeadline ? ymdShift(earliestDeadline, -LIEN_DESK_HOLD_REASK_DAYS) : ymdShift(todayYmd, 7)
  const floor = reask < todayYmd ? todayYmd : reask
  if (reason === 'promised' && promiseYmd && promiseYmd < floor) return promiseYmd < todayYmd ? todayYmd : promiseYmd
  return floor
}

/** A held item whose hold_until has arrived is asked again. */
export function holdExpired(item: Pick<LienDeskItemRow, 'status' | 'hold_until'>, todayYmd: string): boolean {
  return item.status === 'held' && Boolean(item.hold_until) && (item.hold_until as string) <= todayYmd
}

// ---------- the Dashboard lines ----------

export type LienDeskNeedsYou = {
  office: {
    /** Jobs with a notice to draft (to_draft + needs_owner), and the months across them. */
    jobs: number
    months: number
    dollars: number
    needsOwner: number
    earliestDeadline: string | null
    /** Approved notices waiting for the run. */
    ready: number
    /** The next deadline on the office's pile (v2.3704) — what the Dashboard's one lien card leads with. */
    next: LienDeskNextDeadline
    /** Letter two (v2.3760): sent notices at day 10+ with no payment, no GC okay and no owner call. Set by the hook (`letterTwoByJobFrom`). */
    letterTwo?: { due: number; overdue: number; jobIds: string[] }
  }
  leader: {
    jobs: number
    dollars: number
    earliestDeadline: string | null
    /** The earliest affidavit day among the awaiting jobs at `earliestDeadline` (v2.7273), for the money card when that window is the one already closed. */
    affidavitBy: string | null
    /** Put a GC on notice (v2.3479): awaiting items the office prepared as one run per GC, one card each for the leader. Set by the hooks (`lienDeskBatches`). */
    batches?: LienDeskBatch[]
    /** Approved notices the leader has not signed (v2.5087): the run holds them until his name is on them. */
    toSign?: number
  }
  held: number
  /**
   * Windows that closed with nothing recorded (v2.3679) — what the Dashboard names until someone notes it. Since v2.7273
   * (punch list #335, row 4) the count is split by the job's affidavit day: `lateNotice` holds the jobs whose affidavit
   * can still be filed, so a late notice still carries the lien and the card says *send the late notice by <day>*;
   * `gone` the jobs whose affidavit day has passed too, the loss the card has always named.
   */
  missed: {
    /** Every job with a closed, unrecorded window — `lateNotice` and `gone` together. */
    jobs: number
    months: number
    dollars: number
    /** One line per job, worst first; `label` is filled by the hook (the kernel has no job names). */
    lines: LienDeskMissedLine[]
    /** The jobs whose affidavit day is still ahead: a late notice can go. `by` is the earliest of those days. */
    lateNotice: { jobs: number; months: number; dollars: number; by: string | null }
    /** The jobs whose affidavit day has passed too, or is unknown: the lien right on that work is gone. */
    gone: { jobs: number; months: number; dollars: number }
  }
}

/** The office's next deadline (v2.3704): every drafting-pile job whose earliest window closes that day. `gcNames` is filled by the hook. */
export type LienDeskNextDeadline = {
  deadline: string | null
  notices: number
  dollars: number
  gcIds: string[]
  gcNames: string[]
  /** In To draft (drafting, or drafted and saved). */
  toDraft: number
  /** Still waiting on the owner of record. */
  needsOwner: number
  /**
   * The earliest affidavit day among those jobs (v2.7273), for a `deadline` already closed: while it is ahead the
   * Pipeline's money card says *send the late notice by <day>* instead of calling the window closed for good; null
   * when none of them has one.
   */
  affidavitBy: string | null
}

/** A job with a closed, unrecorded window — the Dashboard's line and the desk's deep link (v2.3679). */
export type LienDeskMissedLine = {
  jobId: string
  gcCustomerId: string | null
  months: string[]
  openBalance: number
  label: string
  /** The job's § 53.052 day (v2.7273); null when unknown. */
  affidavitDay: string | null
  /** That day is still ahead: a late notice can still go and the lien is not gone. */
  lateNotice: boolean
}

/** A run the office prepared for one GC and sent to the leader — every awaiting item carrying the same batch reason. */
export type LienDeskBatch = {
  gcId: string
  gcName: string
  jobs: number
  dollars: number
  reason: string
  earliestDeadline: string | null
}

export function summarizeLienDeskForNeedsYou(queue: LienDeskQueue): LienDeskNeedsYou {
  const draftPile = [...queue.piles.needs_owner, ...queue.piles.to_draft]
  const draftDeadlines = draftPile.map((e) => e.earliestDeadline).filter((d): d is string => Boolean(d)).sort()
  const awaitingDeadlines = queue.piles.awaiting.map((e) => e.earliestDeadline).filter((d): d is string => Boolean(d)).sort()
  return {
    office: {
      jobs: draftPile.length,
      months: draftPile.reduce((s, e) => s + (e.item?.months.length || e.dueMonths.length), 0),
      dollars: draftPile.reduce((s, e) => s + e.openBalance, 0),
      needsOwner: queue.piles.needs_owner.length,
      earliestDeadline: draftDeadlines[0] ?? null,
      ready: queue.piles.ready.length,
      next: lienDeskNextDeadline(queue),
    },
    leader: {
      jobs: queue.piles.awaiting.length,
      dollars: queue.piles.awaiting.reduce((s, e) => s + e.openBalance, 0),
      earliestDeadline: awaitingDeadlines[0] ?? null,
      affidavitBy: queue.piles.awaiting.filter((e) => e.earliestDeadline === (awaitingDeadlines[0] ?? null)).map((e) => e.affidavitDay).filter((d): d is string => Boolean(d)).sort()[0] ?? null,
      toSign: queue.piles.ready.filter((e) => e.item && lienChipSigned(signatureColumnsOf(e.item), lienFieldsHash(e.item.fields)) === 'unsigned').length,
    },
    held: queue.piles.held.length,
    missed: lienDeskMissedSummary(queue),
  }
}

/** The office's next deadline (v2.3704): the drafting-pile jobs whose earliest window is the soonest one. */
export function lienDeskNextDeadline(queue: LienDeskQueue): LienDeskNextDeadline {
  const pile = [...queue.piles.needs_owner, ...queue.piles.to_draft].filter((e) => e.earliestDeadline)
  const deadline = pile.map((e) => e.earliestDeadline as string).sort()[0] ?? null
  const at = deadline ? pile.filter((e) => e.earliestDeadline === deadline) : []
  const gcIds = [...new Set(at.map((e) => e.gcCustomerId).filter((v): v is string => Boolean(v)))]
  return {
    deadline,
    notices: at.length,
    dollars: at.reduce((s, e) => s + e.openBalance, 0),
    gcIds,
    gcNames: [],
    toDraft: at.filter((e) => e.pile === 'to_draft').length,
    needsOwner: at.filter((e) => e.pile === 'needs_owner').length,
    affidavitBy: at.map((e) => e.affidavitDay).filter((d): d is string => Boolean(d)).sort()[0] ?? null,
  }
}

/**
 * Every job with a closed window nobody recorded, biggest balance first (v2.3679), told apart by the affidavit's day
 * (v2.7273): while it is ahead a late notice can still go, so the job counts under `lateNotice` and is not called gone;
 * once it has passed too, or is unknown, the job counts under `gone`.
 */
export function lienDeskMissedSummary(queue: LienDeskQueue): LienDeskNeedsYou['missed'] {
  const lines: LienDeskMissedLine[] = queue.entries
    .filter((e) => e.missedUnrecorded.length > 0)
    .map((e) => ({
      jobId: e.jobId,
      gcCustomerId: e.gcCustomerId,
      months: e.missedUnrecorded.slice(),
      openBalance: e.openBalance,
      label: '',
      affidavitDay: e.affidavitDay,
      lateNotice: e.affidavitDaysLeft != null && e.affidavitDaysLeft >= 0,
    }))
    .sort((a, b) => b.openBalance - a.openBalance)
  const count = (list: LienDeskMissedLine[]) => ({
    jobs: list.length,
    months: list.reduce((s, l) => s + l.months.length, 0),
    dollars: list.reduce((s, l) => s + l.openBalance, 0),
  })
  const late = lines.filter((l) => l.lateNotice)
  return {
    ...count(lines),
    lines,
    lateNotice: { ...count(late), by: late.map((l) => l.affidavitDay).filter((d): d is string => Boolean(d)).sort()[0] ?? null },
    gone: count(lines.filter((l) => !l.lateNotice)),
  }
}

// ---------- the office's draft: what blocks it (v2.3450) ----------

export type LienDraftBlockReason = 'no_gc' | 'no_owner' | 'public_owner' | 'no_months'

export type LienDraftReadiness = { ready: true; reason: null } | { ready: false; reason: LienDraftBlockReason }

/**
 * Whether a notice can be drafted and sent for this entry, and the first
 * reason it cannot. A public owner (a city, county, ISD, the State — see
 * `ownerKind`) is never drafted: a mechanic's lien does not attach to public
 * property; the remedy is a claim on the GC's payment bond. The order is the
 * order the pane lists its checks: GC, owner, months.
 */
export function draftReadiness(input: { ownerHold?: string | null; gcName: string; ownerName: string; ownerMailingAddress: string; monthsCount: number; /** The property's stored answer and every name read (`lienPropertyIsPublic`); absent, the printed name alone is asked, as before. */ ownerIsPublic?: boolean }): LienDraftReadiness {
  if (!input.gcName.trim()) return { ready: false, reason: 'no_gc' }
  if (input.ownerHold || !input.ownerName.trim() || !input.ownerMailingAddress.trim()) return { ready: false, reason: 'no_owner' }
  if (input.ownerIsPublic ?? ownerKind(input.ownerName) === 'public') return { ready: false, reason: 'public_owner' }
  if (input.monthsCount <= 0) return { ready: false, reason: 'no_months' }
  return { ready: true, reason: null }
}

/** The sentence the desk shows on a public-owner item (attorney-facing wording from the second-pass design). */
export const PUBLIC_OWNER_DESK_SENTENCE = "Public property — a mechanic's lien does not attach; the remedy is a claim on the GC's payment bond. Talk to the attorney."
