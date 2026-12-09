/**
 * Tying a change order's ends (punch list #491, PR 3): a signed change order goes on the job its bid already
 * has in one press, and a change order that names no bid is put on one.
 *
 * Pure. The writes are in `changeOrderOnJobIo.ts`.
 */
import { val } from '../valuesInPlace'
import { changeOrderNetChangeCents, formatSignedCentsUsd } from '../estimateChangeOrder'
import { normalizeEstimateLineItemsFromJson } from '../estimateLineItemNormalize'
import { fixturesPayloadForCreateJobFromEstimate, type CreateJobFixtureRpcRow } from '../createJobFromEstimateSubmit'

/** Where **Put on job** can go without a search: the one job made from the bid. */
export type PutOnJobPlan<J> =
  | { kind: 'one'; job: J }
  /** The bid has no job yet, so the change order's page makes or finds one. */
  | { kind: 'none' }
  /** The bid has several jobs, so a person picks. */
  | { kind: 'several'; count: number }

/** The job a signed change order goes on in one press, when the bid has exactly one. */
export function putOnJobPlan<J>(jobs: ReadonlyArray<J>): PutOnJobPlan<J> {
  if (jobs.length === 1) return { kind: 'one', job: jobs[0] as J }
  return jobs.length === 0 ? { kind: 'none' } : { kind: 'several', count: jobs.length }
}

/** What the apply sends: the Specific Work lines, and the net the job price moves by. */
export function putOnJobPayload(estimate: { line_items_snapshot?: unknown; total_cents: number | null }): { fixtures: CreateJobFixtureRpcRow[]; netCents: number } {
  // A credit line is negative by design, so the lines are read unclamped.
  const lines = normalizeEstimateLineItemsFromJson(estimate.line_items_snapshot, { allowNegative: true })
  const fixtures = fixturesPayloadForCreateJobFromEstimate(lines)
  // The same rule as the database function: with no lines the estimate's total moves the job.
  const netCents = fixtures.length === 0 ? Math.round(estimate.total_cents ?? 0) : changeOrderNetChangeCents(lines)
  return { fixtures, netCents }
}

/** "The job price goes up by $11,875.00." A credit goes down, and nothing does not move. */
export function jobPriceMoveWords(netCents: number): string {
  if (netCents === 0) return 'The job price does not move.'
  const amount = formatSignedCentsUsd(Math.abs(netCents))
  return netCents > 0 ? `The job price goes up by ${amount}.` : `The job price goes down by ${amount}.`
}

export type PutOnJobConfirm = { title: string; message: string; confirmLabel: string }

/** The confirm before a change order goes on a job: what joins the job, and what its price moves by. */
export function putOnJobConfirmWords(input: { number: number | null; jobWords: string; lineCount: number; netCents: number }): PutOnJobConfirm {
  const which = input.number ? `change order ${input.number}` : 'this change order'
  const lines = input.lineCount === 0 ? 'It has no lines to add.' : input.lineCount === 1 ? 'Its 1 line joins the job’s Specific Work.' : `Its ${input.lineCount} lines join the job’s Specific Work.`
  return {
    title: `Put ${which} on ${input.jobWords}?`,
    message: `${lines} ${jobPriceMoveWords(input.netCents)} A change order goes on one job, once.`,
    confirmLabel: `Put on job ${input.jobWords}`,
  }
}

/** After the press: "Change order 2 is on JP2231." */
export function putOnJobDoneWords(number: number | null, jobWords: string): string {
  return number ? `Change order ${number} is on ${jobWords}.` : `The change order is on ${jobWords}.`
}

/**
 * A change order can take a bid while it is a draft or once it is signed. The database lets nobody change a
 * sent or a declined one, so the press is not offered there.
 */
export function canPutOnBid(status: string | null | undefined): boolean {
  return status === 'draft' || status === 'customer_accepted'
}

/** Why a change order with no bid offers no press, or '' when it does. */
export function putOnBidHeldWords(status: string | null | undefined): string {
  if (canPutOnBid(status)) return ''
  return status === 'sent' ? 'It can go on a bid once the customer signs it.' : ''
}

export type PutOnBidConfirm = { title: string; message: string; confirmLabel: string }

/** The confirm before a change order is put on a bid. */
export function putOnBidConfirmWords(input: { bidWords: string; onJob: boolean }): PutOnBidConfirm {
  return {
    title: `Put this change order on ${input.bidWords}?`,
    message: input.onJob
      ? 'It joins the list of that bid’s change orders. The job it is on takes this bid too, when the job names none.'
      : 'It joins the list of that bid’s change orders, and takes its number on the contract.',
    confirmLabel: 'Put on this bid',
  }
}

/** The signed detail's last words: "not on JP2231 yet", the job marked as a value. */
export function notOnJobWords(jobWords: string | null | undefined): string {
  const job = (jobWords ?? '').trim()
  return job ? `not on ${val('job', job)} yet` : 'not on the job yet'
}
