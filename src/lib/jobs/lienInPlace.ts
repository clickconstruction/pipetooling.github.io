/**
 * Every lien on record, sorted into where it stands after it is filed (v2.9141; the owner's words of 2026-12-01 on the
 * Board's last bin, *Use "lien in place"*, then *I want a section below that for "Paid awaiting release" … and then
 * below that … a section called lien released and this should all be a part of that greater flow chart with arrows
 * going to them*, and on the drawing, *please build it right now*).
 *
 * The Board's last bin held a lien for the thirty days after the desk marked it filed, so two chips stood beside ten
 * filed liens on Payoffs. This kernel reads the liens Payoffs reads, every filed affidavit on record that is not
 * voided (`lienPayoffPlaces` over `readLienPayoffFacts`), and asks Payoffs' own rule where each one stands
 * (`lienPayoffStep`), so the Board and Payoffs cannot count differently:
 *
 * - **in place**: money is still owed (`money`). It carries its suit day, § 53.158, a year from the last day the
 *   affidavit could have been filed (`suitDeadlineFor`). The days left show on its chip from ninety days, amber, and
 *   are red from thirty.
 * - **lapsed**: still owed and the suit day has passed. A closed end. It stays until someone records a decision.
 * - **paid awaiting release**: paid, and the county has recorded no release (`bank`, `release`, `county`). Once a
 *   release was asked for in writing its chip counts the ten days to the day the release is due (v2.9156,
 *   `releaseDue`), amber, and red once that day has passed.
 * - **released**: the county recorded the release (`done`). Kept ninety days from that day, and every one of them
 *   with `keepAll`, which **Show all** on the bin's line turns on (v2.9159).
 *
 * The suit day hangs on the job's filing deadline, which the desk reads only for a job still in its affidavit rows.
 * Where it does not read, the lien stands in place with no day and no colour. The kernel never guesses one.
 *
 * Pure: Payoffs' rows and a filing deadline by job in, the four lists out.
 */
import { daysBetweenYmd, formatYmdMonthDay } from './billedExpectedPay'
import { countedLabel } from '../batchWords'
import { checkAnswerWords, checkName } from './checkCleared'
import { LIEN_SUIT_COUNSEL_LEAD_DAYS, suitDeadlineFor } from './lienDeadlines'
import { COUNSEL_CALLED_DOOR, counselCalledFoot, readCounselCalled, type CounselCalled } from './lienCounselCalled'
import { LAPSED_ANSWERED_DOOR, lapsedAnswerTitle, lapsedAnsweredFoot, readLapsedAnswer, type LapsedAnswer } from './lienLapsedAnswer'
import { LIEN_PAYOFF_WORDS, type LienPayoffRow } from './lienPayoff'
import { releaseDue } from './lienPayoffCard'

export type LienFlowBin = 'in_place' | 'paid' | 'released' | 'lapsed'

/** Counsel is due, and a chip says its days left, from this many days before the suit day. */
export const LIEN_SUIT_AMBER_DAYS = LIEN_SUIT_COUNSEL_LEAD_DAYS
/** A chip is red from this many days before the suit day. */
export const LIEN_SUIT_RED_DAYS = 30
/** A released lien stays on the Board this many days after the county recorded its release. */
export const LIEN_RELEASED_KEEP_DAYS = 90

export type LienFlowLien = {
  affidavitId: string
  jobId: string
  jobNumber: string
  bin: LienFlowBin
  /** The suit day (YYYY-MM-DD) of a lien in place or lapsed; null when the job's filing deadline does not read. */
  suitYmd: string | null
  /** Whole days to the suit day, negative once past; null with no suit day. */
  daysLeft: number | null
  tone: 'red' | 'amber' | 'quiet'
  /** The words after the job's number on the chip; '' when the number says it all. */
  note: string
  /** What the job's sent bills still owe. */
  open: number
  /** A paid lien whose release was asked for in writing: the day that release is due, ten days on (v2.9156). */
  releaseDueYmd?: string | null
  /** Whole days to `releaseDueYmd`, negative once past. */
  releaseDaysLeft?: number | null
  /** A lapsed lien's job name as Payoffs reads it, for the window that answers it (v2.9201). */
  jobName?: string
  /** What the office answered on a lapsed lien, with who and when (v2.9201, `lienLapsedAnswer.ts`). On `lapsedAnswered` alone. */
  answer?: LapsedAnswer
  /** How many of the job's liens stand in this bin, on the job's one chip, when there is more than one (v2.9269). */
  liens?: number
}

/** The words a chip adds after its own when its job has more than one lien in the bin: *release owed · 2 liens*. */
export function liensInBinWords(count: number): string {
  return count > 1 ? `${count} liens` : ''
}

/** A chip's words past the job's number: the lien's own, then the count of the job's liens in the bin when over one. */
export function lienChipNote(lien: Pick<LienFlowLien, 'note' | 'liens'>): string {
  return [lien.note, liensInBinWords(lien.liens ?? 0)].filter(Boolean).join(' · ')
}

/**
 * What a lien past its payment asks of the office, for To do (v2.9163, punch list #472 step 6). `release`: the release
 * is owed now, Payoffs' stop `release`. `copy`: the county recorded the release and its stamped copy has not gone out.
 * `bank`: paid, and the bank has not cleared the money, so nothing is the office's to do yet.
 */
export type LienFlowOwed = {
  owes: 'release' | 'copy' | 'bank'
  affidavitId: string
  jobId: string
  jobNumber: string
  /** The job's name as Payoffs reads it, or ''. A lien's job may be one the desk no longer lists, so the row is named from here. */
  jobName: string
  /** The day of the last payment, or ''. */
  paidYmd: string
  /** The day a release was asked for in writing, or ''. */
  askedYmd: string
  /** The day that release is due, ten days on; null with no written request. On `release` and `bank` alone. */
  dueYmd: string | null
  /** Whole days to `dueYmd`, negative once past. */
  daysLeft: number | null
  /** The day the county recorded the release, or ''. On `copy` alone. */
  recordedYmd: string
}

/**
 * A lien in place that counsel is due on and nobody has called about (v2.9207, punch list #472 step 8): inside the
 * ninety days before its suit day, with no call on record. One To do row each, **Call counsel ›**.
 */
/** A lien in place whose call to counsel is on record, with the call (v2.9271). */
export type LienFlowCounselCalled = { affidavitId: string; jobId: string; jobNumber: string; jobName: string; call: CounselCalled }

export type LienFlowCounsel = {
  affidavitId: string
  jobId: string
  jobNumber: string
  /** The job's name as Payoffs reads it, or ''. */
  jobName: string
  suitYmd: string
  /** Whole days to the suit day, zero on the day. */
  daysLeft: number
}

export type LienFlow = {
  inPlace: LienFlowLien[]
  paid: LienFlowLien[]
  released: LienFlowLien[]
  /** The liens past their suit day that nobody has answered yet. An answered one leaves the closed end (v2.9201). */
  lapsed: LienFlowLien[]
  /** The lapsed liens the office answered, each with its answer, the newest answer first. Off the Board, and reached from the line under the closed end so a wrong answer can be taken back. Absent on a flow built by hand. */
  lapsedAnswered?: LienFlowLien[]
  /**
   * Every lien past its suit day by its id, answered or not (finding 1017). `lapsed` keeps one line a job, so a
   * job's second lapsed lien is not among its entries; this list holds each one. Absent on a flow built by hand.
   */
  lapsedLienIds?: string[]
  /** The line under the closed end while one is in reach: *2 answered*. '' with none. */
  lapsedFoot?: string
  /** The door on that line. '' with none. */
  lapsedDoor?: string
  /** Released liens older than the ninety days, left off the Board. */
  releasedOlder: number
  /** The line under *Lien in place*: the soonest suit day and how many liens counsel is due on, *none* included. '' with no suit day. */
  inPlaceFoot: string
  /** The door at the end of that line while a call to counsel is on record (v2.9271): *Show ›*. '' with none. Absent on a flow built by hand. */
  inPlaceDoor?: string
  /** The liens in place with a call to counsel on record, the soonest suit day first, for the list behind that door. Absent on a flow built by hand. */
  counselCalled?: LienFlowCounselCalled[]
  /** The line under *Lien released*; '' with none. */
  releasedFoot: string
  /** Every released lien is listed, the older ones too (v2.9159, **Show all**). */
  releasedAll?: boolean
  /** The door on that line while a released lien is older than the ninety days: *Show all ›*, or the way back. '' with none. */
  releasedDoor?: string
  /** Paid liens whose release is owed now: Payoffs' stop `release`. The count on *Make N release ›*. */
  toRelease: number
  /** Released liens whose stamped copy has not gone out. The count on *Mail N copy ›*. */
  copiesToMail: number
  /** The liens in place counsel is due on with no call on record, the soonest suit day first, for To do's rows (v2.9207). Absent on a flow built by hand. */
  counsel?: LienFlowCounsel[]
  /** The same liens one by one, for To do's rows: every release owed, every copy to mail, and each paid lien at the bank. In the bins' own order. Absent on a flow built by hand. */
  owed?: LienFlowOwed[]
  /** What holds each job's release, by job id, for the desk's path (finding 818, `lienReleaseHoldOf`). A job with nothing holding it has no entry. Absent on a flow built by hand. */
  holds?: Record<string, LienReleaseHold>
}

/**
 * What holds a job's release, as Payoffs reads it (punch list #479 step 9, finding 818). `waits`: its last check has
 * not cleared, with the day the tab's dead presses name, or null when no day is named. `noPayment`: nothing is open
 * and the job keeps no payment (#477, finding 810). The liens of one job share its bills and payments, so the hold
 * is the job's.
 */
export type LienReleaseHold = { waits?: { ymd: string | null }; noPayment?: boolean }

/** A lien's hold off its Payoffs row, or null. The day is the gate's own: named only when the wait is *until then*. */
export function lienReleaseHoldOf(step: LienPayoffRow['step']): LienReleaseHold | null {
  if (step.step === 'bank') {
    const named = step.check && checkAnswerWords(step.check, checkName('')).wait === 'until then' ? step.check.clearsYmd : null
    return { waits: { ymd: named ?? null } }
  }
  if (step.step === 'money' && step.noPayment) return { noPayment: true }
  return null
}

/** The door on the line under *Lien released* (v2.9159): every released lien, and the way back to the ninety days. */
export const LIEN_RELEASED_DOOR_WORDS = { all: 'Show all ›', last: `The last ${LIEN_RELEASED_KEEP_DAYS} days ›` } as const

const RELEASE_OWED = 'release owed'
/** On the chip of a lien in place whose saved release is held because the bills owe again (finding 985). */
export const RELEASE_HELD = 'release held'
const COPY_TO_MAIL = 'copy to mail'

/**
 * The liens past their suit day, answered or not (finding 1008). The desk's To do and its copies window leave these
 * out: a lien the Board holds as lapsed is not asked for its mailing. Empty while the flow has not been read.
 */
export function lapsedLienIdsOf(flow: Pick<LienFlow, 'lapsed' | 'lapsedAnswered' | 'lapsedLienIds'> | null | undefined): Set<string> {
  // The closed end draws one line a job (finding 1017): the flow's own list holds every lien, and the lines are read too for a flow built by hand.
  return new Set([...(flow?.lapsedLienIds ?? []), ...[...(flow?.lapsed ?? []), ...(flow?.lapsedAnswered ?? [])].map((l) => l.affidavitId)])
}

/**
 * A suit day as the line under *Lien in place* says it (v2.9145, finding 765): with its year whenever that is not this
 * year. The line read *Next suit day Dec 15* for a day a year off, which reads as two weeks off.
 */
export function suitDayWords(suitYmd: string, todayYmd: string): string {
  const year = suitYmd.slice(0, 4)
  return year && year !== todayYmd.slice(0, 4) ? `${formatYmdMonthDay(suitYmd)}, ${year}` : formatYmdMonthDay(suitYmd)
}

const daysWords = (n: number): string => (n === 0 ? 'today' : `${n} ${n === 1 ? 'day' : 'days'}`)

/**
 * The words on a paid lien's chip (v2.9156). With no written request it says where the release stands. With one it
 * counts the ten days: *release due in 4 days*, *release due today*, *release 2 days late*. A lien that waits on the
 * bank or the county keeps that place in front, since the day is not the office's alone to meet: *at the bank · due
 * in 4 days*.
 */
export function paidLienNote(step: LienPayoffRow['step']['step'], dueDaysLeft: number | null): string {
  const where = step === 'bank' ? 'at the bank' : step === 'county' ? 'at the county' : ''
  if (dueDaysLeft == null) return where || RELEASE_OWED
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
  const due = dueDaysLeft > 0 ? `due in ${days(dueDaysLeft)}` : dueDaysLeft === 0 ? 'due today' : `${days(-dueDaysLeft)} late`
  return where ? `${where} · ${due}` : `release ${due}`
}

/** Where every lien on record stands. One lien a job a list: a job with two filed liens keeps the one with the soonest day. */
export function lienFlowOf(rows: ReadonlyArray<LienPayoffRow>, opts: { todayYmd: string; /** The last day the job's affidavit could have been filed, or nothing when the desk does not read one. */ filingDeadline: (jobId: string) => string | null | undefined; /** List every released lien, the ones older than the ninety days too (v2.9159). */ keepAll?: boolean }): LienFlow {
  const inPlace: LienFlowLien[] = []
  const paid: LienFlowLien[] = []
  const released: LienFlowLien[] = []
  const lapsed: LienFlowLien[] = []
  const lapsedAnswered: LienFlowLien[] = []
  let releasedOlder = 0
  // The paid liens whose release is the office's to make now, whatever their chips say (Payoffs' stop `release`).
  const owedNow = new Set<string>()
  // The liens in place someone has called counsel about (v2.9207).
  const counselCalled = new Map<string, CounselCalled>()
  const rowOf = new Map<string, LienPayoffRow>()
  const holds: Record<string, LienReleaseHold> = {}
  for (const row of rows) {
    rowOf.set(row.affidavitId, row)
    const hold = lienReleaseHoldOf(row.step)
    if (hold) holds[row.jobId] = { ...holds[row.jobId], ...hold }
    const base = { affidavitId: row.affidavitId, jobId: row.jobId, jobNumber: row.jobNumber, open: row.open }
    if (row.step.step === 'done') {
      const recorded = row.step.recordedYmd ?? ''
      const age = recorded ? daysBetweenYmd(recorded, opts.todayYmd) : null
      if (age != null && age > LIEN_RELEASED_KEEP_DAYS) {
        releasedOlder += 1
        if (!opts.keepAll) continue
      }
      released.push({ ...base, bin: 'released', suitYmd: null, daysLeft: null, tone: 'quiet', note: row.step.copiesOwed ? COPY_TO_MAIL : '' })
      continue
    }
    if (row.step.step !== 'money') {
      if (row.step.step === 'release') owedNow.add(row.affidavitId)
      const due = releaseDue(row.askedYmd ?? '', opts.todayYmd)
      const late = Boolean(due && due.daysLeft < 0)
      paid.push({ ...base, bin: 'paid', suitYmd: null, daysLeft: null, tone: row.step.warnTone === 'red' || late ? 'red' : due ? 'amber' : 'quiet', note: paidLienNote(row.step.step, due ? due.daysLeft : null), releaseDueYmd: due?.dueYmd ?? null, releaseDaysLeft: due ? due.daysLeft : null })
      continue
    }
    const suitYmd = suitDeadlineFor((opts.filingDeadline(row.jobId) ?? '').slice(0, 10)) || null
    const daysLeft = suitYmd ? daysBetweenYmd(opts.todayYmd, suitYmd) : null
    if (suitYmd && daysLeft != null && daysLeft < 0) {
      // An answered lien leaves the closed end (v2.9201). It stays in reach from the line under the bin for good (v2.9270).
      const answer = readLapsedAnswer(row.fields)
      const lien: LienFlowLien = { ...base, bin: 'lapsed', suitYmd, daysLeft, tone: 'quiet', note: '', jobName: (row.jobName ?? '').trim() }
      if (!answer) lapsed.push(lien)
      else lapsedAnswered.push({ ...lien, note: lapsedAnswerTitle(answer.answer), answer })
      continue
    }
    const due = daysLeft != null && daysLeft <= LIEN_SUIT_AMBER_DAYS
    const called = due ? readCounselCalled(row.fields) : null
    if (called) counselCalled.set(row.affidavitId, called)
    // A saved release held by bills that owe again (finding 985, v2.9423): the lien is in place, and its chip says the hold.
    const held = Boolean(row.step.savedHeld)
    const dueWords = due ? daysWords(daysLeft!) : ''
    inPlace.push({ ...base, bin: 'in_place', suitYmd, daysLeft, tone: daysLeft != null && daysLeft <= LIEN_SUIT_RED_DAYS ? 'red' : due || held ? 'amber' : 'quiet', note: held ? (dueWords ? `${RELEASE_HELD} · ${dueWords}` : RELEASE_HELD) : dueWords })
  }
  // The soonest suit day first, then the liens with no day, by job number.
  const byNumber = (a: LienFlowLien, b: LienFlowLien) => a.jobNumber.localeCompare(b.jobNumber, undefined, { numeric: true })
  const byDay = (a: LienFlowLien, b: LienFlowLien) => (a.daysLeft != null && b.daysLeft != null && a.daysLeft !== b.daysLeft ? a.daysLeft - b.daysLeft : (a.daysLeft == null ? 1 : 0) - (b.daysLeft == null ? 1 : 0) || byNumber(a, b))
  // The job's one chip says how many of its liens stand in the bin when there is more than one (the owner's pick, 2026-12-03).
  const counted = (list: ReadonlyArray<LienFlowLien>, shown: LienFlowLien[]): LienFlowLien[] => {
    const count = new Map<string, number>()
    for (const l of list) count.set(l.jobId, (count.get(l.jobId) ?? 0) + 1)
    return shown.map((l) => ((count.get(l.jobId) ?? 0) > 1 ? { ...l, liens: count.get(l.jobId) } : l))
  }
  const onePerJob = (list: LienFlowLien[], order: (a: LienFlowLien, b: LienFlowLien) => number): LienFlowLien[] => {
    const seen = new Set<string>()
    return counted(list, [...list].sort(order).filter((l) => (seen.has(l.jobId) ? false : (seen.add(l.jobId), true))))
  }
  const placed = onePerJob(inPlace, byDay)
  const next = placed.find((l) => l.suitYmd)
  // Counsel is due on a lien inside the ninety days until someone records the call (v2.9207). The called ones are said beside the count.
  const dueOn = placed.filter((l) => l.daysLeft != null && l.daysLeft <= LIEN_SUIT_AMBER_DAYS)
  const toCall = dueOn.filter((l) => !counselCalled.has(l.affidavitId))
  const counsel = toCall.length
  const calledLiens = dueOn.filter((l) => counselCalled.has(l.affidavitId))
  const calledFoot = counselCalledFoot(calledLiens.length)
  // A job keeps one chip a bin, and it is the lien that asks the most of the office (finding 818). The counts and To
  // do's rows below read every lien, so a second lien of one job is never left out of *Make N release ›*.
  const firstPerJob = (list: LienFlowLien[], rank: (l: LienFlowLien) => number): LienFlowLien[] => {
    const best = new Map<string, LienFlowLien>()
    for (const l of list) {
      const has = best.get(l.jobId)
      if (!has || rank(l) < rank(has)) best.set(l.jobId, l)
    }
    return counted(list, [...best.values()])
  }
  const allReleased = [...released].sort(byNumber)
  const kept = firstPerJob(released, (l) => (l.note === COPY_TO_MAIL ? 0 : 1)).sort(byNumber)
  // A release with a due day first, the soonest first, then the rest by job number.
  const byReleaseDay = (a: LienFlowLien, b: LienFlowLien) => {
    const x = a.releaseDaysLeft ?? null
    const y = b.releaseDaysLeft ?? null
    return x != null && y != null && x !== y ? x - y : (x == null ? 1 : 0) - (y == null ? 1 : 0) || byNumber(a, b)
  }
  const paidRank = (l: LienFlowLien): number => (owedNow.has(l.affidavitId) ? 0 : rowOf.get(l.affidavitId)?.step.step === 'bank' ? 1 : 2)
  const allPaid = [...paid].sort(byReleaseDay)
  const waiting = firstPerJob(allPaid, paidRank).sort(byReleaseDay)
  // Every answered lien is listed, two on one job too: an answer is the lien's own, and each must be reachable to take back.
  // Kept in reach for good (v2.9270), so the list can grow long: the newest answer first, then the soonest suit day.
  const answered = [...lapsedAnswered].sort((a, b) => (b.answer?.at ?? '').localeCompare(a.answer?.at ?? '') || byDay(a, b))
  // One entry a lien the bins count, so To do's rows and the bins' presses can never disagree.
  const owedOf = (l: LienFlowLien, owes: LienFlowOwed['owes']): LienFlowOwed => {
    const row = rowOf.get(l.affidavitId)
    return { owes, affidavitId: l.affidavitId, jobId: l.jobId, jobNumber: l.jobNumber, jobName: (row?.jobName ?? '').trim(), paidYmd: row?.step.paid?.ymd ?? '', askedYmd: row?.askedYmd ?? '', dueYmd: owes === 'copy' ? null : l.releaseDueYmd ?? null, daysLeft: owes === 'copy' ? null : l.releaseDaysLeft ?? null, recordedYmd: owes === 'copy' ? row?.step.recordedYmd ?? '' : '' }
  }
  const owed: LienFlowOwed[] = [
    ...allPaid.filter((l) => owedNow.has(l.affidavitId)).map((l) => owedOf(l, 'release')),
    ...allReleased.filter((l) => l.note === COPY_TO_MAIL).map((l) => owedOf(l, 'copy')),
    ...allPaid.filter((l) => rowOf.get(l.affidavitId)?.step.step === 'bank').map((l) => owedOf(l, 'bank')),
  ]
  return {
    owed,
    holds,
    inPlace: placed,
    paid: waiting,
    toRelease: allPaid.filter((l) => owedNow.has(l.affidavitId)).length,
    copiesToMail: allReleased.filter((l) => l.note === COPY_TO_MAIL).length,
    released: kept,
    lapsed: onePerJob(lapsed, byDay),
    lapsedLienIds: [...lapsed, ...lapsedAnswered].map((l) => l.affidavitId),
    lapsedAnswered: answered,
    lapsedFoot: lapsedAnsweredFoot(answered.length),
    lapsedDoor: answered.length > 0 ? LAPSED_ANSWERED_DOOR : '',
    releasedOlder,
    // The count is said when it is none too (v2.9156, finding 766): a line with no count read as a count not made.
    inPlaceFoot: next ? `Next suit day ${suitDayWords(next.suitYmd!, opts.todayYmd)} · counsel is due on ${counsel > 0 ? counsel : 'none'}${calledFoot ? ` · ${calledFoot}` : ''}` : '',
    inPlaceDoor: next && calledLiens.length > 0 ? COUNSEL_CALLED_DOOR : '',
    counselCalled: calledLiens.map((l) => ({ affidavitId: l.affidavitId, jobId: l.jobId, jobNumber: l.jobNumber, jobName: (rowOf.get(l.affidavitId)?.jobName ?? '').trim(), call: counselCalled.get(l.affidavitId)! })),
    counsel: toCall.map((l) => ({ affidavitId: l.affidavitId, jobId: l.jobId, jobNumber: l.jobNumber, jobName: (rowOf.get(l.affidavitId)?.jobName ?? '').trim(), suitYmd: l.suitYmd!, daysLeft: l.daysLeft! })),
    releasedFoot: opts.keepAll && releasedOlder > 0 ? `Every released lien · ${releasedOlder} older than ${LIEN_RELEASED_KEEP_DAYS} days` : kept.length > 0 || releasedOlder > 0 ? `The last ${LIEN_RELEASED_KEEP_DAYS} days${releasedOlder > 0 ? ` · ${releasedOlder} older on Payoffs` : ''}` : '',
    releasedAll: Boolean(opts.keepAll),
    releasedDoor: releasedOlder > 0 ? (opts.keepAll ? LIEN_RELEASED_DOOR_WORDS.last : LIEN_RELEASED_DOOR_WORDS.all) : '',
  }
}

/** One press a bin past the filing (v2.9142): the next act its liens share. Every one opens Payoffs, where the act is done lien by lien. */
export type LienFlowPress = { bin: Exclude<LienFlowBin, 'lapsed'>; label: string; title: string; /** A door, not a task: no lit edge on the bin. */ quiet: boolean }

/**
 * The presses the three bins carry, each named for what it does with its count. *Lien in place* has today's Payoffs
 * door, **Someone paid ›**, while it holds a lien. *Paid awaiting release* says how many releases are owed now.
 * *Lien released* says how many stamped copies are still to mail. A bin with nothing to do has no press.
 */
export function lienFlowPresses(flow: Pick<LienFlow, 'inPlace' | 'toRelease' | 'copiesToMail'>): LienFlowPress[] {
  const out: LienFlowPress[] = []
  if (flow.inPlace.length > 0) out.push({ bin: 'in_place', label: LIEN_PAYOFF_WORDS.open, title: 'Open Payoffs to record a payment on a filed lien', quiet: true })
  if (flow.toRelease > 0) out.push({ bin: 'paid', label: `${countedLabel('Make', flow.toRelease, 'release')} ›`, title: 'Open Payoffs, where each paid lien has its own press to make the release', quiet: false })
  if (flow.copiesToMail > 0) out.push({ bin: 'released', label: `${countedLabel('Mail', flow.copiesToMail, ['copy', 'copies'])} ›`, title: 'Open Payoffs to record the day each release’s stamped copy went out', quiet: false })
  return out
}
