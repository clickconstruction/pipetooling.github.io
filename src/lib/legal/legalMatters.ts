/**
 * Legal matters kernel (Legal portal PR 2, v2.3313): the stored side of the
 * Legal desk — a matter per paying account, its stage, the firm, held-entry
 * overrides, the review request — and the derivations the desk, the Pipeline
 * row chip and the dev's Needs You card read. Pure: no React, no supabase.
 * Row shapes are typed by hand until the migration is applied and the
 * generated types catch up.
 */
import { LEGAL_DEFAULT_FEE, type LegalFeeModel } from './legalPacket'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { describeAge, LEGAL_FIRM_ENTRY_AGE, type AgeDescription } from '../ageState'
import { LEGAL_ACTIVE_STAGES, LEGAL_END_STAGES, LEGAL_STAGE_LIST, legalMatterOnPortal } from '../../../supabase/functions/_shared/legalStages'
import { isCounselReadEntry } from './counselRead'

/** One list with the functions (#85 item 16): `supabase/functions/_shared/legalStages.ts`. */
export const LEGAL_STAGES = LEGAL_STAGE_LIST
export type LegalStage = (typeof LEGAL_STAGES)[number]

export type LegalFirmRow = {
  id: string
  name: string
  handling_name: string
  email: string
  phone: string
  contingency_pct: number
  filing_cost: number
  active: boolean
  /** When the row was made; the county map's hues go by it, oldest first (v2.5756). */
  created_at?: string
  /** The firm's answers to Start here (v2.4821, `_shared/legalFirmIntake.ts`); absent before the migration. */
  intake?: unknown
  intake_sent_at?: string | null
  intake_sent_by?: string
  intake_seen_at?: string | null
}

export type LegalMatterRow = {
  /** Null retains automatic grouping by payer in Collections. */
  claim_job_ids?: string[] | null
  id: string
  payer_key: string
  customer_id: string | null
  payer_name: string
  firm_id: string | null
  stage: string
  ready_marked_by: string | null
  ready_marked_at: string | null
  released_at: string | null
  handling_name: string
  note_to_firm: string
  review_requested_by: string | null
  review_requested_at: string | null
  review_request_note: string
  held_overrides: unknown
  fees_to_statement: boolean
  closed_at: string | null
  closed_reason: string
  updated_at: string
  /** v2.4643's settlement floor, one of the two or neither; null and unread since v2.6170 (punch list #218) retired the gate. */
  settlement_floor_amount?: number | null
  settlement_floor_pct?: number | null
  /** The narrative for the firm (v2.4812); absent before the migration. */
  narrative_md?: string | null
  narrative_updated_at?: string | null
  narrative_updated_by?: string | null
  /** The office's pull-back (#85 item 16): when and why. Absent before the migration. */
  pulled_at?: string | null
  pulled_reason?: string
  /** In house (v2.5847): when, who, and one line of why; absent before the migration. */
  in_house_at?: string | null
  in_house_by?: string | null
  in_house_why?: string
}

export type LegalMatterJobRow = { matter_id: string; job_id: string }

export type LegalEntryRow = {
  action_owner_id?: string | null
  action_kind?: import('./legalActions').ActionKind | null
  reminder_days?: number | null
  id: string
  matter_id: string
  kind: string
  amount: number | null
  body: string
  occurred_on: string
  meta: unknown
  via_portal: boolean
  created_by: string | null
  acknowledged_at: string | null
  created_at: string
  /** Undone with a reason (#85 item 18): struck through, out of every total. Absent before the migration (and from an older function). */
  voided_at?: string | null
  voided_via_portal?: boolean
  void_reason?: string
}

export function isLegalStage(raw: string | null | undefined): raw is LegalStage {
  return (LEGAL_STAGES as readonly string[]).includes(raw ?? '')
}

export function legalStageLabel(stage: string | null | undefined): string {
  switch (stage) {
    case 'in_house': return 'In house'
    case 'referred': return 'With the firm · new'
    case 'demand': return 'With the firm · demand sent'
    case 'suit': return 'With the firm · suit filed'
    case 'judgment': return 'With the firm · judgment'
    case 'post_judgment': return 'With the firm · after judgment'
    case 'payment_plan': return 'With the firm · payment plan'
    case 'settled': return 'Settled'
    case 'uncollectible': return 'Uncollectible'
    case 'dismissed': return 'Dismissed'
    case 'written_down': return 'Written down'
    case 'pulled': return 'Pulled back'
    default: return 'Under review'
  }
}

/** The firm is working the stage (referred through a payment plan). The portal's rule adds the open ends: see `matterIsWithFirm`. */
export function stageIsWithFirm(stage: string | null | undefined): boolean {
  return (LEGAL_ACTIVE_STAGES as readonly string[]).includes(stage ?? '')
}

/** One of the firm's ends: settled · uncollectible · dismissed (#85 item 16). */
export function stageIsFirmEnd(stage: string | null | undefined): boolean {
  return (LEGAL_END_STAGES as readonly string[]).includes(stage ?? '')
}

/**
 * The firm sees the matter and may act on it: a working stage, or an end the
 * office has not closed yet (#85 item 16 — a settled matter stays open for the
 * check and the last costs). The same rule `legal-portal` reads.
 */
export function matterIsWithFirm(m: Pick<LegalMatterRow, 'stage' | 'closed_at'> | null | undefined): boolean {
  return m ? legalMatterOnPortal(m) : false
}

/** The office runs the case itself (v2.5847, punch list #172): offers and questions for counsel open, nothing on the portal. */
export function matterIsInHouse(m: Pick<LegalMatterRow, 'stage' | 'closed_at'> | null | undefined): boolean {
  return Boolean(m && m.stage === 'in_house' && !m.closed_at)
}

/** The firm reached an end the office still has to close. */
export function matterAwaitsClose(m: Pick<LegalMatterRow, 'stage' | 'closed_at'> | null | undefined): boolean {
  return Boolean(m && stageIsFirmEnd(m.stage) && !m.closed_at)
}

/** Closed for good: written down, or an end the office closed. */
export function matterIsClosed(m: Pick<LegalMatterRow, 'stage' | 'closed_at'> | null | undefined): boolean {
  return Boolean(m && (m.stage === 'written_down' || (stageIsFirmEnd(m.stage) && m.closed_at)))
}

/** Stage alone, for callers without the row: written down or a firm end. Prefer `matterIsClosed`, which tells an open settlement from a closed one. */
export function stageIsClosed(stage: string | null | undefined): boolean {
  return stage === 'written_down' || stageIsFirmEnd(stage)
}

/** The row chip on the Pipeline: nothing while an account is simply under review; a chip once the office asked for a dev or the firm has it. */
export function legalRowChip(matter: LegalMatterRow | null | undefined): { label: string; tone: 'blue' | 'legal' | 'neutral' } | null {
  if (!matter) return null
  if (stageIsWithFirm(matter.stage)) return { label: `⚖ ${legalStageLabel(matter.stage).replace('With the firm · ', '')}`, tone: 'legal' }
  if (matterAwaitsClose(matter)) return { label: `⚖ ${legalStageLabel(matter.stage).toLowerCase()} · close it`, tone: 'legal' }
  if (matterIsClosed(matter)) return { label: `⚖ ${legalStageLabel(matter.stage)}`, tone: 'neutral' }
  if (matter.review_requested_at) return { label: '⚖ review requested', tone: 'blue' }
  return null
}

export function heldOverridesOf(matter: LegalMatterRow | null | undefined): Record<string, boolean> {
  const raw = matter?.held_overrides
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, boolean> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'boolean') out[k] = v
  return out
}

/** Where the office's reason for each hold rides (#85 item 29): inside `held_overrides`, a key the boolean readers skip. */
export const HELD_REASONS_KEY = '_reasons'

/** The office's reason for each held entry, keyed like the overrides; {} when none were written. */
export function heldReasonsOf(matter: LegalMatterRow | null | undefined): Record<string, string> {
  const raw = matter?.held_overrides
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const reasons = (raw as Record<string, unknown>)[HELD_REASONS_KEY]
  if (!reasons || typeof reasons !== 'object' || Array.isArray(reasons)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(reasons as Record<string, unknown>)) if (typeof v === 'string') out[k] = v
  return out
}

/**
 * The `held_overrides` to save after holding one entry back (with the office's
 * reason) or sharing it again (`reason` null). Since #85 item 29 everything
 * goes to counsel unless held: only `true` is kept, an old `false` is dropped,
 * and a hold without a reason is refused by the caller.
 */
export function withHold(matter: LegalMatterRow | null | undefined, key: string, reason: string | null): Record<string, unknown> {
  const holds = Object.fromEntries(Object.entries(heldOverridesOf(matter)).filter(([, v]) => v === true)) as Record<string, unknown>
  const reasons = heldReasonsOf(matter)
  if (reason != null && reason.trim()) {
    holds[key] = true
    reasons[key] = reason.trim()
  } else {
    delete holds[key]
    delete reasons[key]
  }
  for (const k of Object.keys(reasons)) if (holds[k] !== true) delete reasons[k]
  return Object.keys(reasons).length ? { ...holds, [HELD_REASONS_KEY]: reasons } : holds
}

export function feeModelOf(firm: LegalFirmRow | null | undefined): LegalFeeModel {
  if (!firm) return LEGAL_DEFAULT_FEE
  const pct = Number(firm.contingency_pct)
  const cost = Number(firm.filing_cost)
  return { contingencyPct: Number.isFinite(pct) ? pct / 100 : LEGAL_DEFAULT_FEE.contingencyPct, filingCost: Number.isFinite(cost) ? cost : LEGAL_DEFAULT_FEE.filingCost }
}

export function indexMatters(matters: ReadonlyArray<LegalMatterRow>, links: ReadonlyArray<LegalMatterJobRow>): { byPayerKey: Map<string, LegalMatterRow>; byJobId: Map<string, LegalMatterRow>; jobIdsByMatter: Map<string, string[]> } {
  const byId = new Map(matters.map((m) => [m.id, m] as const))
  const byPayerKey = new Map(matters.map((m) => [m.payer_key, m] as const))
  const byJobId = new Map<string, LegalMatterRow>()
  const jobIdsByMatter = new Map<string, string[]>()
  for (const l of links) {
    const m = byId.get(l.matter_id)
    if (!m) continue
    byJobId.set(l.job_id, m)
    jobIdsByMatter.set(m.id, [...(jobIdsByMatter.get(m.id) ?? []), l.job_id])
  }
  return { byPayerKey, byJobId, jobIdsByMatter }
}

// ---------------------------------------------------------------------------
// The dev's Needs You card
// ---------------------------------------------------------------------------

export type LegalReviewAccount = { key: string; name: string; reviewDays: number | null; balance: number }

export type LegalReviewSummary = {
  underReview: number
  withFirm: number
  requested: Array<{ key: string; name: string; by: string | null; note: string; days: number | null }>
  oldestDays: number | null
  /** The account the card opens on: a requested one first, else the oldest. */
  firstKey: string | null
  balanceUnderReview: number
}

/** Collections accounts not yet with a firm or closed, requested-first, oldest next. */
export function buildLegalReview(
  accounts: ReadonlyArray<LegalReviewAccount>,
  matters: ReadonlyArray<LegalMatterRow>,
  todayYmd: string,
  userNameOf: (id: string | null) => string | null = () => null,
): LegalReviewSummary {
  const byKey = new Map(matters.map((m) => [m.payer_key, m] as const))
  const under = accounts.filter((a) => {
    const m = byKey.get(a.key)
    return !m || (!matterIsWithFirm(m) && !matterIsClosed(m))
  })
  const withFirm = accounts.filter((a) => matterIsWithFirm(byKey.get(a.key))).length
  const requested = under
    .filter((a) => byKey.get(a.key)?.review_requested_at)
    .map((a) => {
      const m = byKey.get(a.key) as LegalMatterRow
      // An instant: its day in APP_CALENDAR_TZ, as the desk's own "asked N days ago" reads it.
      const at = calendarYmdInAppTzFromIso(m.review_requested_at ?? '')
      return { key: a.key, name: a.name, by: userNameOf(m.review_requested_by), note: m.review_request_note, days: /^\d{4}-\d{2}-\d{2}$/.test(at) ? daysBetween(at, todayYmd) : null }
    })
    .sort((x, y) => (y.days ?? 0) - (x.days ?? 0))
  const oldest = under.reduce<number | null>((m, a) => (a.reviewDays == null ? m : m == null ? a.reviewDays : Math.max(m, a.reviewDays)), null)
  const oldestAccount = [...under].sort((x, y) => (y.reviewDays ?? -1) - (x.reviewDays ?? -1))[0] ?? null
  return {
    underReview: under.length,
    withFirm,
    requested,
    oldestDays: oldest,
    firstKey: requested[0]?.key ?? oldestAccount?.key ?? null,
    balanceUnderReview: under.reduce((s, a) => s + a.balance, 0),
  }
}

function daysBetween(fromYmd: string, toYmd: string): number {
  const a = Date.UTC(Number(fromYmd.slice(0, 4)), Number(fromYmd.slice(5, 7)) - 1, Number(fromYmd.slice(8, 10)))
  const b = Date.UTC(Number(toYmd.slice(0, 4)), Number(toYmd.slice(5, 7)) - 1, Number(toYmd.slice(8, 10)))
  return Math.round((b - a) / 86_400_000)
}

export type LegalRecipientRow = {
  id: string
  firm_id?: string
  name: string
  email: string
  role: string
  mode: string
  scope: string
  digest_weekday: number
  digest_time: string
  confirmed_at: string | null
  paused_at: string | null
  added_via_portal?: boolean
  removed_at?: string | null
  /** v2.4662: when emails to this person began failing, and the mail service's last refusal; null while they go through. */
  send_failed_since?: string | null
  send_error?: string | null
}

export type ReleaseRecipientLine = { name: string; email: string; bucket: 'now' | 'digest' | 'unconfirmed' | 'stopped'; why: string }

export const WEEKDAY_LABELS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

/**
 * Who at the firm hears about a release, by their own rules (PR 5) — the same
 * rules `legal-notify-dispatch` applies: only confirmed, unpaused people; mode
 * `now` hears right away and `digest` on their day; scope `mine` only when they
 * are the matter's handling person. Nobody is on the list → nobody is emailed
 * (the firm row's email is a contact, not a subscriber — confirm-by-click is
 * the rule, and the office never confirmed it).
 */
export function releaseRecipients(firm: LegalFirmRow | null | undefined, handlingName: string, recipients: ReadonlyArray<LegalRecipientRow> = []): ReleaseRecipientLine[] {
  if (!firm) return []
  const handling = handlingName.trim() || firm.handling_name.trim()
  const live = recipients.filter((r) => !r.removed_at)
  return live.map((r) => {
    const isHandling = handling !== '' && r.name.trim().toLowerCase() === handling.toLowerCase()
    if (!r.confirmed_at) return { name: r.name, email: r.email, bucket: 'unconfirmed', why: 'has not clicked their confirmation — nothing goes there' }
    if (r.paused_at) return { name: r.name, email: r.email, bucket: 'stopped', why: 'stopped their emails' }
    if (r.scope === 'mine' && !isHandling) return { name: r.name, email: r.email, bucket: 'stopped', why: 'only their own matters' }
    if (r.mode === 'digest') return { name: r.name, email: r.email, bucket: 'digest', why: `${WEEKDAY_LABELS[r.digest_weekday] ?? 'Mon'} ${r.digest_time} digest${isHandling ? ' — handling' : ''}` }
    return { name: r.name, email: r.email, bucket: 'now', why: isHandling ? 'handling — right away' : 'right away' }
  })
}

// ---------------------------------------------------------------------------
// The office's Needs You line for the firm's acts (PR 4)
// ---------------------------------------------------------------------------

/**
 * An entry the firm wrote on its portal that the office has not acknowledged and nobody undid: it
 * waits on the office. A step the firm planned on the timeline (kind plan, v2.5800) is a plan, not
 * an act waiting on the office. Answering a firm's question acknowledges it, so an answered
 * question no longer waits.
 */
export function firmEntryWaitsOnOffice(e: Pick<LegalEntryRow, 'via_portal' | 'acknowledged_at' | 'voided_at' | 'kind'>): boolean {
  return e.via_portal && !e.acknowledged_at && !e.voided_at && e.kind !== 'plan'
}

/**
 * How long a firm entry has waited on the office (punch list #184 sweep B): whole days since the
 * firm wrote it, on the LEGAL_FIRM_ENTRY_AGE scale, two days amber, five red. Null once it no
 * longer waits. The desk draws it beside the entry's pill or press and keeps the ledger's order.
 */
export function firmEntryWait(e: Pick<LegalEntryRow, 'via_portal' | 'acknowledged_at' | 'voided_at' | 'kind' | 'created_at'>, now?: Date | number): AgeDescription | null {
  if (!firmEntryWaitsOnOffice(e)) return null
  return describeAge(e.created_at, now, LEGAL_FIRM_ENTRY_AGE)
}

export type LegalFirmActivity = {
  /** Unacknowledged entries the firm wrote through its portal. */
  count: number
  fees: number
  feeTotal: number
  steps: number
  questions: number
  /** The firm's settlement asks from before v2.6170 retired the floor, waiting on a sign-off (#85 item 20) — counted apart from questions. */
  settlements: number
  /** The firm's reads of how the case tries (punch list #218 PR 2), waiting to be acknowledged. */
  reads: number
  /** The firm's answers to the office's asks (#41 PR 3), and how many of them are sign-offs granted. */
  answers: number
  signoffs: number
  payments: number
  paymentTotal: number
  /** The account the card opens on: a settlement to sign off first, then a payment, then a question, then an answer, then the newest. */
  firstKey: string | null
  firstName: string | null
  latestAt: string | null
}

export function buildFirmActivity(entries: ReadonlyArray<LegalEntryRow>, matters: ReadonlyArray<LegalMatterRow>): LegalFirmActivity {
  const byId = new Map(matters.map((m) => [m.id, m] as const))
  const open = entries.filter((e) => firmEntryWaitsOnOffice(e) && byId.has(e.matter_id)).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const isSettlement = (e: LegalEntryRow) => e.kind === 'question' && e.meta != null && typeof e.meta === 'object' && (e.meta as { flavor?: unknown }).flavor === 'settlement'
  const kindRank = (e: LegalEntryRow) => (isSettlement(e) ? 0 : e.kind === 'payment_received' ? 1 : e.kind === 'question' ? 2 : e.kind === 'answer' ? 3 : 4)
  const first = [...open].sort((a, b) => kindRank(a) - kindRank(b) || b.created_at.localeCompare(a.created_at))[0] ?? null
  const fm = first ? byId.get(first.matter_id) ?? null : null
  const sum = (k: string) => open.filter((e) => e.kind === k).reduce((s, e) => s + Number(e.amount ?? 0), 0)
  return {
    count: open.length,
    fees: open.filter((e) => e.kind === 'fee' || e.kind === 'cost').length,
    feeTotal: sum('fee') + sum('cost'),
    steps: open.filter((e) => e.kind === 'step').length,
    questions: open.filter((e) => e.kind === 'question' && !isSettlement(e)).length,
    settlements: open.filter(isSettlement).length,
    reads: open.filter(isCounselReadEntry).length,
    answers: open.filter((e) => e.kind === 'answer').length,
    signoffs: open.filter((e) => e.kind === 'answer' && e.meta != null && typeof e.meta === 'object' && (e.meta as { signedOff?: unknown }).signedOff === true).length,
    payments: open.filter((e) => e.kind === 'payment_received').length,
    paymentTotal: sum('payment_received'),
    firstKey: fm?.payer_key ?? null,
    firstName: fm?.payer_name ?? null,
    latestAt: open[0]?.created_at ?? null,
  }
}

