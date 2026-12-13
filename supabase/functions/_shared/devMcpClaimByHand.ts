// A lien claim set by hand, or cleared, from the dev seat (v2.9736 / 0.145.0, punch list #513, piece 1: a claim was
// worked out from the open bills while a signed release sat in a mailbox, and the seat could not say otherwise).
//
// plan_claim_by_hand → apply_claim_by_hand is the Lien desk's own control: the claim box on the Monthly notices pane
// (src/components/jobs/LienClaimBox.tsx → saveLienClaimCorrection / clearLienClaimCorrection in
// src/lib/jobs/lienClaimCorrectionIo.ts). One row a job on job_lien_claim_corrections, written as the dev under RLS:
// an amount off what the sent bills owe, a required reason, who and when. The row is an amount off, never a figure
// kept, so the claim still moves when a bill is paid; the plan says so. The Affidavits pane and plan_affidavit_draft
// already read the row, and so does the job's next monthly notice: the plan names both.
//
// What the seat adds, because nobody is looking at the desk: the plan reads the desk's own reader for the job, says
// the worked-out amount, the new amount, the reason and the claim line the paper would carry, and refuses in words
// once the paper is sent for approval, approved, held, filed or missed. A leader approved a figure; the seat does not
// change it under them.
//
// No wrapper RPC and no migration: the dry run is this server's read, hashed with the payload.
// Pure: no env reads, no network; the test runs a recording fake (src/lib/devMcp/devMcpClaimByHand.test.ts).

import { correctedClaim } from './gcKernels/lib/jobs/lienClaimCorrection.ts'
import { AFFIDAVIT_DRAFT_WINDOW_DAYS, affidavitDeskEntry, readAffidavitDraftWorld, type AffidavitDraftReads, type AffidavitDraftWorld, type Json } from './devMcpAffidavitDraft.ts'
import { jobLabelOf } from './devMcpJobMarks.ts'

export const CLAIM_BY_HAND_VERBS = ['plan_claim_by_hand', 'apply_claim_by_hand'] as const
export type ClaimByHandVerb = (typeof CLAIM_BY_HAND_VERBS)[number]
export function isClaimByHandVerb(name: string): name is ClaimByHandVerb {
  return (CLAIM_BY_HAND_VERBS as readonly string[]).includes(name)
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** The longest reason the seat takes: a sentence or two, as the desk's one-line box holds. */
export const CLAIM_BY_HAND_REASON_MAX = 500
/** The largest claim the seat takes, in dollars: a slipped digit is refused, never written. */
export const CLAIM_BY_HAND_AMOUNT_MAX = 10_000_000

const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : 0)
const cents = (n: number): number => Math.round(n * 100) / 100
const usd = (n: number): string => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

export type ClaimByHandPayload = { action: 'claim_set'; job_id: string; amount: number; reason: string } | { action: 'claim_clear'; job_id: string; reason: string }
export type ClaimByHandInput = { ok: true; p: ClaimByHandPayload; target: string; planHash: string | null } | { ok: false; error: string }

const SHAPE =
  'needs claim — { job_id (a jobs_ledger.id — find_job), action: "set" | "clear", amount (set only: the dollars the paper claims, 0 or more, at most two decimals), reason (why, in a sentence: what the record shows) }. One job a call.'

/** plan_claim_by_hand / apply_claim_by_hand's input, shaped. Whether the desk would take it is the dry run's to say. */
export function claimByHandInput(verb: ClaimByHandVerb, input: Json): ClaimByHandInput {
  const src = obj(input.claim)
  const jobId = str(src?.job_id).toLowerCase()
  const action = str(src?.action)
  if (!src || !UUID_RE.test(jobId) || (action !== 'set' && action !== 'clear')) return { ok: false, error: `${verb} ${SHAPE}` }
  const reason = str(src.reason)
  if (!reason) return { ok: false, error: `${verb} needs claim.reason — why the claim is ${action === 'set' ? 'set by hand' : 'cleared'}, in a sentence. The desk's own box refuses a claim with no reason.` }
  if (reason.length > CLAIM_BY_HAND_REASON_MAX) return { ok: false, error: `${verb}: claim.reason is ${reason.length} characters and the seat takes ${CLAIM_BY_HAND_REASON_MAX}. Say it shorter; the papers themselves belong in the job's Documents.` }
  let p: ClaimByHandPayload
  if (action === 'set') {
    const raw = src.amount
    const amount = typeof raw === 'number' ? raw : NaN
    if (!Number.isFinite(amount) || amount < 0) return { ok: false, error: `${verb} needs claim.amount — a number, the dollars the paper claims, 0 or more. Not a string and not an amount off: the seat works the amount off out.` }
    if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) return { ok: false, error: `${verb}: claim.amount ${amount} has more than two decimals.` }
    if (amount > CLAIM_BY_HAND_AMOUNT_MAX) return { ok: false, error: `${verb}: claim.amount ${amount} is over ${usd(CLAIM_BY_HAND_AMOUNT_MAX)}, which the seat refuses as a slipped digit.` }
    p = { action: 'claim_set', job_id: jobId, amount: cents(amount), reason }
  } else {
    if (src.amount !== undefined && src.amount !== null) return { ok: false, error: `${verb}: a clear takes no claim.amount. It puts the claim back to what the sent bills owe.` }
    p = { action: 'claim_clear', job_id: jobId, reason }
  }
  let planHash: string | null = null
  if (verb.startsWith('apply_')) {
    const h = typeof input.plan_hash === 'string' ? input.plan_hash.trim().toLowerCase() : ''
    if (!/^[0-9a-f]{64}$/.test(h)) return { ok: false, error: `${verb} needs plan_hash — the 64-hex value ${verb.replace('apply_', 'plan_')} replied with.` }
    planHash = h
  }
  return { ok: true, p, target: jobId, planHash }
}

/** The log keeps the job, the act and the figure. The reason stays in it too: a clear leaves no row to hold it. */
export function claimByHandArgsForLog(args: Json): Json {
  const src = obj(args.claim)
  return { claim: { job_id: src?.job_id ?? null, action: src?.action ?? null, amount: src?.amount ?? null, reason: str(src?.reason).slice(0, CLAIM_BY_HAND_REASON_MAX) }, ...(typeof args.plan_hash === 'string' ? { plan_hash: args.plan_hash } : {}) }
}

// ── the world and the dry run ────────────────────────────────────────────────────────────────────────────────────

/** The claim set by hand as the table holds it today. */
export type ClaimByHandStanding = { amountOff: number; reason: string; carry: boolean; hasSplit: boolean; setByName: string; setAt: string }
export type ClaimByHandWorld = { desk: AffidavitDraftWorld; standing: ClaimByHandStanding | null }

export const CLAIM_BY_HAND_COLS = 'job_id,amount_off,per_month,reason,carry,set_by_name,set_at'

export async function readClaimByHandWorld(reads: AffidavitDraftReads, p: ClaimByHandPayload): Promise<ClaimByHandWorld> {
  const desk = await readAffidavitDraftWorld(reads, { action: 'affidavit_draft', job_id: p.job_id })
  if (!desk.job) return { desk, standing: null }
  const row = (await reads.rows('job_lien_claim_corrections', `select=${CLAIM_BY_HAND_COLS}&job_id=eq.${desk.job.id}`))[0]
  const split = obj(row?.per_month)
  return {
    desk,
    standing: row ? { amountOff: num(row.amount_off), reason: str(row.reason), carry: row.carry !== false, hasSplit: Boolean(split && Object.keys(split).length > 0), setByName: str(row.set_by_name), setAt: str(row.set_at) } : null,
  }
}

/** The one write the apply makes: the desk's own upsert, as an insert or a patch of the job's one row, or its delete. */
export type ClaimByHandWrite = { kind: 'insert'; row: Json } | { kind: 'update'; jobId: string; patch: Json } | { kind: 'delete'; jobId: string }
export type ClaimByHandDryRun = { ok: true; reply: Json; write: ClaimByHandWrite } | { ok: false; refused: string }

/** The piles the seat will not change a claim under: the paper is past a draft, and its figure is someone's decision. */
const PAST_A_DRAFT: Record<string, string> = {
  awaiting: 'its affidavit is sent for approval',
  ready: 'its affidavit is approved',
  held: 'its affidavit is on hold',
  filed: 'its affidavit is filed',
  missed: 'its filing window has closed',
}
const DESK_PILE_WORDS: Record<string, string> = { needs_property: 'Needs property info', needs_notice: 'Waiting on its notice', to_draft: 'To send' }

const NOT_DONE = 'The claim alone. No paper is drafted, sent for approval, approved, held, printed, signed or filed, no bill and no payment is touched, and nobody is told. Send for approval, approve, sign, notarize and record with the county stay with people.'

/**
 * What the plan says and what the hash commits to: the worked-out amount, the claim set by hand before and after, the
 * reason, the claim line the paper would carry, and the row. Refuses a job not visible, one the desk lists no window
 * for, one whose paper is past a draft, a set that changes nothing and a clear with nothing to clear.
 */
export function claimByHandDryRun(p: ClaimByHandPayload, world: ClaimByHandWorld, who: { userId: string; name: string | null }, todayYmd: string, nowIso: string): ClaimByHandDryRun {
  const job = world.desk.job
  if (!job) return { ok: false, refused: `No job ${p.job_id} is visible to you — find_job resolves a number or a name.` }
  const label = jobLabelOf(job)
  if (!world.desk.row) return { ok: false, refused: `${label}: the Lien desk lists no affidavit window for this job in the next ${AFFIDAVIT_DRAFT_WINDOW_DAYS} days, so there is no worked-out claim to set against. The desk lists a job while its sent bills are unpaid and its filing window is open; the job's Lien window says which of the two is missing.` }
  const entry = affidavitDeskEntry(world.desk, todayYmd)
  if (!entry) return { ok: false, refused: `${label}: its affidavit was filed and has left the desk. The seat does not change a claim behind a filed paper.` }
  const past = PAST_A_DRAFT[entry.pile]
  if (past) return { ok: false, refused: `${label}: ${past}, and the seat does not change a claim under a paper that is past a draft. Open it on the Lien desk under Affidavits; the person whose paper it is decides there.` }

  const workedOut = cents(Math.max(0, entry.openBalance))
  const standing = world.standing
  const before = cents(correctedClaim(workedOut, standing ? ({ amountOff: standing.amountOff } as never) : null).claim)
  const beforeBlock = standing ? { claim: before, amount_off: cents(standing.amountOff), reason: standing.reason, set_by: standing.setByName || null, set_at: standing.setAt || null, carries: standing.carry, split_by_month: standing.hasSplit } : null
  const desk = { pile: DESK_PILE_WORDS[entry.pile] ?? entry.pile, file_by: entry.deadline, days_left: entry.daysLeft, has_a_draft: Boolean(entry.item) }
  const riders = {
    the_notice_reads_it_too: 'The same row rides to the job’s monthly notices on the Lien desk until it is cleared. After a notice goes out, the next one asks Still true? first.',
    ...(entry.item ? { the_draft: 'The job has a drafted affidavit. The desk draws the paper from the job’s records each time it is opened, so it reads the claim as it stands; plan_affidavit_draft → apply_affidavit_draft refreshes the figure the draft row keeps.' } : {}),
  }

  if (p.action === 'claim_clear') {
    if (!standing) return { ok: false, refused: `${label}: no claim is set by hand on this job. Its papers claim ${usd(workedOut)}, what its sent bills still owe.` }
    return {
      ok: true,
      write: { kind: 'delete', jobId: job.id },
      reply: {
        action: p.action,
        job: { id: job.id, label },
        desk,
        worked_out: workedOut,
        before: beforeBlock,
        after: { claim: workedOut, set_by_hand: false },
        reason: p.reason,
        reason_is_kept: 'In the seat’s own call log alone: the desk keeps no row once a claim is cleared.',
        paper_would_say: `The affidavit would claim ${usd(workedOut)}, what the job’s sent bills still owe, with no claim set by hand.`,
        ...riders,
        writes: { deletes_the_row: 'job_lien_claim_corrections', job_id: job.id },
        says: `${label}: the claim set by hand (${usd(before)}) is cleared. Its papers claim ${usd(workedOut)} again.`,
        not_done: NOT_DONE,
      },
    }
  }

  const amountOff = cents(workedOut - p.amount)
  if (Math.abs(amountOff) < 0.005) return { ok: false, refused: `${label}: ${usd(p.amount)} is what the desk works out from the sent bills already, so there is nothing to set by hand.${standing ? ' To drop the claim set by hand that stands, call with action "clear".' : ''}` }
  if (standing && Math.abs(cents(standing.amountOff) - amountOff) < 0.005 && standing.reason === p.reason && standing.carry && !standing.hasSplit) return { ok: false, refused: `${label}: the claim is already set by hand to ${usd(p.amount)} for that reason. Nothing would change.` }
  const over = amountOff < 0
  // The desk's own row, key for key (saveLienClaimCorrection): the claim carries, a look is asked for again, no split by month.
  // The stamps are the apply's own minute, so they stay out of what the hash commits to.
  const rowForPlan: Json = { amount_off: amountOff, per_month: null, reason: p.reason, carry: true, set_by: who.userId, set_by_name: (who.name ?? '').trim(), looked_at: null, looked_by_name: '' }
  const fieldsRow: Json = { ...rowForPlan, set_at: nowIso, updated_at: nowIso }
  const write: ClaimByHandWrite = standing ? { kind: 'update', jobId: job.id, patch: fieldsRow } : { kind: 'insert', row: { job_id: job.id, ...fieldsRow } }
  return {
    ok: true,
    write,
    reply: {
      action: p.action,
      job: { id: job.id, label },
      desk,
      worked_out: workedOut,
      before: beforeBlock,
      after: { claim: p.amount, set_by_hand: true, amount_off: amountOff, over_what_the_bills_owe: over },
      reason: p.reason,
      paper_would_say: `The affidavit would claim ${usd(p.amount)}: the ${usd(workedOut)} its sent bills owe ${over ? 'plus' : 'less'} the ${usd(Math.abs(amountOff))} set by hand, “${p.reason}”.`,
      kept_as_an_amount_off: `The desk keeps ${usd(Math.abs(amountOff))} ${over ? 'on top of' : 'off'} what the sent bills owe, never the figure itself. When a bill is paid or another is sent the claim moves with it; plan again then.`,
      ...(over ? { over_what_the_bills_owe: 'The claim is more than the app says is unpaid. On a notice only the leader’s own press sends that; read it to the person before applying.' } : {}),
      ...(standing?.hasSplit ? { clears_the_split: 'A split by month typed on the desk stands on this job. The seat sets one figure, so the split is cleared; type it again in the desk’s claim box if the paper needs it.' } : {}),
      ...riders,
      writes: standing ? { changes_the_row: 'job_lien_claim_corrections', job_id: job.id } : { a_new_row: 'job_lien_claim_corrections', job_id: job.id },
      row: rowForPlan,
      says: `${label}: the claim is set by hand to ${usd(p.amount)}, ${usd(Math.abs(amountOff))} ${over ? 'over' : 'under'} the ${usd(workedOut)} its sent bills owe.`,
      not_done: NOT_DONE,
    },
  }
}

/** The apply's reply, from the row read back: what the claim reads now, and where a person sees it. */
export function claimByHandAppliedWords(p: ClaimByHandPayload, label: string, workedOut: number, back: { amountOff: number; reason: string } | null): Json {
  if (p.action === 'claim_clear') {
    if (back) return { action: p.action, ok: false, why: `${label}: the row is still there after the delete (RLS kept it, or another session set it again since the plan). Plan again.` }
    return { action: p.action, ok: true, claim: workedOut, set_by_hand: false, next: `${label} claims ${usd(workedOut)} again, what its sent bills owe. The Lien desk shows it on Monthly notices and Affidavits. Nothing was drafted, sent for approval, approved or filed.` }
  }
  const want = cents(workedOut - p.amount)
  if (!back || Math.abs(cents(back.amountOff) - want) >= 0.005 || back.reason !== p.reason) return { action: p.action, ok: false, why: `${label}: the row read back does not hold this claim (RLS let no write through, or another session changed it since the plan). Plan again.` }
  return {
    action: p.action,
    ok: true,
    claim: p.amount,
    set_by_hand: true,
    amount_off: want,
    next: `${label} claims ${usd(p.amount)}, set by hand. The Lien desk shows it on Monthly notices, in the claim box with its reason, and under Affidavits; plan_affidavit_draft reads the whole paper back. read_rows on job_lien_claim_corrections (job_id eq ${p.job_id}) reads the row. Nothing was drafted, sent for approval, approved or filed.`,
  }
}
