/**
 * The door a signed-in person of ours tells a job's people through (punch list #494, PR 3). `notify-job-change` is the
 * function the client calls after a press of its own changes a job: a caller hands the kind of change and the record's
 * id, never the words. This file reads the record with the service key, decides whether anyone is to be told, and
 * hands the facts to `notifyJobChange`, the one sender. So a caller cannot push a crew words of their own, and cannot
 * tell them of a paper the customer has not signed.
 *
 * The first change through it is a signed change order the office puts on a job (**Put on job**,
 * `apply_estimate_to_job`). A change order names no job when the customer signs, so `accept-estimate` tells the
 * people only when the paper's bid has exactly one job. For a bid with none or several the office picks the job
 * afterwards, and this door tells that job's people then. A job whose people were already told of this paper is told
 * nothing again: the receipts say so.
 *
 * Imported by `notify-job-change` alone. The sender is handed in, so this file imports no `web-push` and
 * `src/lib/jobChanges/jobChangeDoor.test.ts` runs it over a canned client.
 */
// deno-lint-ignore-file no-explicit-any
import { changeOrderSignedFacts, notifyJobChange, type JobChangeNotifyResult } from './jobChangeNotify.ts'
import type { PushToPerson } from './pushHoursSend.ts'

/** The kinds of change a caller may ask the door to tell. Each is read back from its own record. */
export const DOOR_KINDS = ['change_order_signed'] as const
export type DoorKind = (typeof DOOR_KINDS)[number]

/** What the caller asks: the kind of change and the record's id. */
export interface DoorAsk {
  kind: DoorKind
  id: string
}

/** A refusal: the words and the HTTP status the function answers. */
export interface DoorRefusal {
  error: string
  status: number
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The ask off the request's body, or why it is refused. */
export function doorAskOf(body: unknown): DoorAsk | DoorRefusal {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
  const kind = DOOR_KINDS.find((k) => k === b.kind)
  if (!kind) return { error: 'Unknown kind of change', status: 400 }
  const id = typeof b.id === 'string' ? b.id.trim() : ''
  if (!UUID.test(id)) return { error: 'Missing the record’s id', status: 400 }
  return { kind, id }
}

/** The roles that put a change order on a job: the office and the estimators. */
const MAY_TELL: Record<DoorKind, readonly string[]> = {
  change_order_signed: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

/** True when a person of this role may ask the door to tell a job's people of this kind of change. */
export function doorRoleMay(role: string | null | undefined, kind: DoorKind): boolean {
  return typeof role === 'string' && MAY_TELL[kind].includes(role)
}

/** What the door answers the client: counts only, never a name. */
export interface DoorAnswer {
  success: true
  /** How many people a receipt was kept for: everyone the change was for. */
  told: number
  /** Of those, how many phones took the push now. */
  pushed: number
  /** Of those, how many are held for their hours. */
  held: number
  /** True when this job's people were told of this change before, and nobody is told again. */
  already: boolean
  /** Why nobody was told, when nobody was and it is not `already`. */
  why?: string
}

const NOBODY: DoorAnswer = { success: true, told: 0, pushed: 0, held: 0, already: false }

function answerOf(result: JobChangeNotifyResult): DoorAnswer {
  if (result.people.length === 0) return { ...NOBODY, why: 'Nobody is on this job to tell.' }
  return { success: true, told: result.receipts, pushed: result.sent.length, held: result.held.length, already: false }
}

/**
 * A signed change order the office just put on a job: tells that job's people, once. Refuses a paper that is not a
 * change order and one the customer has not signed. A paper on no job, and a job already told of it, tell nobody and
 * are no refusal. `callerId` is the person who pressed: they are not told of their own press.
 */
export async function tellOfChangeOrderOnJob(
  admin: any,
  estimateId: string,
  callerId: string | null,
  sendTo: PushToPerson | null,
  opts: { now?: Date; log?: (message: string) => void } = {},
): Promise<DoorAnswer | DoorRefusal> {
  const log = opts.log ?? console.error
  const { data: row, error } = await admin.from('estimates').select('id, doc_kind, status, job_ledger_id, title, change_order_fields').eq('id', estimateId).maybeSingle()
  if (error) return { error: `Could not read the change order: ${error.message}`, status: 500 }
  if (!row || row.doc_kind !== 'change_order') return { error: 'No change order with that id', status: 404 }
  if (row.status !== 'customer_accepted') return { error: 'The customer has not signed this change order', status: 409 }
  const signed = changeOrderSignedFacts(row)
  if (!signed) return { ...NOBODY, why: 'The change order is on no job yet.' }

  // Once for a job: the people on its one job may have been told when the customer signed.
  const before = await admin.from('job_change_receipts').select('id').eq('change_kind', 'change_order_signed').eq('change_id', signed.facts.changeId).eq('job_id', signed.jobId).limit(1)
  if (before.error) return { error: `Could not read who was told: ${before.error.message}`, status: 500 }
  if ((before.data ?? []).length > 0) return { ...NOBODY, already: true }

  return answerOf(await notifyJobChange(admin, { jobId: signed.jobId, facts: signed.facts, madeBy: callerId, now: opts.now, log }, sendTo))
}
