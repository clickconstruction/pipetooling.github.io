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
 * Two more changes go through it, both pressed on the GC desk (the owner's pick of 2026-12-08, a signed change order
 * and an answered RFI push): the owner's change order the office records as signed (**Record their answer**,
 * `gc_answer_change_order`), and an RFI's answer (`gc_answer_rfi`). Each tells the people on the project's Pipeline
 * job (`gc_projects.billing_job_id`); a project that bills no Pipeline job has no crew of ours to tell.
 *
 * The owner's own signature in their portal tells the same people the same way: `submit-portal-request` calls
 * `tellOfGcChangeOrderSigned` with no caller, and the words then say the customer signed.
 *
 * Imported by `notify-job-change` and `submit-portal-request`. The sender is handed in, so this file imports no
 * `web-push` and `src/lib/jobChanges/jobChangeDoor.test.ts` runs it over a canned client.
 */
// deno-lint-ignore-file no-explicit-any
import type { ChangeOrderSignedFacts, JobChangeFacts, RfiAnsweredFacts } from './gcKernels/lib/jobChanges/changePushWords.ts'
import { changeOrderSignedFacts, notifyJobChange, type JobChangeNotifyResult } from './jobChangeNotify.ts'
import type { PushToPerson } from './pushHoursSend.ts'

/** The kinds of change a caller may ask the door to tell. Each is read back from its own record. */
export const DOOR_KINDS = ['change_order_signed', 'gc_change_order_signed', 'rfi_answered'] as const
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

/** The office and the estimators: the roles that put a change order on a job, and the GC desk's own team. */
const OFFICE_TEAM: readonly string[] = ['dev', 'master_technician', 'assistant', 'controller', 'estimator']

/** The roles that make each kind of change. */
const MAY_TELL: Record<DoorKind, readonly string[]> = {
  change_order_signed: OFFICE_TEAM,
  gc_change_order_signed: OFFICE_TEAM,
  rfi_answered: OFFICE_TEAM,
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
  const { data: row, error } = await admin.from('estimates').select('id, doc_kind, status, job_ledger_id, title, change_order_fields').eq('id', estimateId).maybeSingle()
  if (error) return { error: `Could not read the change order: ${error.message}`, status: 500 }
  if (!row || row.doc_kind !== 'change_order') return { error: 'No change order with that id', status: 404 }
  if (row.status !== 'customer_accepted') return { error: 'The customer has not signed this change order', status: 409 }
  const signed = changeOrderSignedFacts(row)
  if (!signed) return { ...NOBODY, why: 'The change order is on no job yet.' }

  // Once for a job: the people on its one job may have been told when the customer signed.
  return tellOnce(admin, signed.jobId, signed.facts, callerId, sendTo, opts)
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const firstLine = (v: unknown): string => text(v).split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? ''

/**
 * The facts of the owner's change order the GC desk holds as signed (`gc_change_orders`): what changed is the first
 * line of its description, the schedule words are its own, else the days it adds. The office recorded the answer
 * unless the customer pressed it in their portal. Null for a row that is not signed.
 */
export function gcChangeOrderSignedFacts(row: { id?: unknown; status?: unknown; description?: unknown; schedule_words?: unknown; days?: unknown; answered_how?: unknown } | null | undefined): ChangeOrderSignedFacts | null {
  const id = text(row?.id)
  if (!row || !id || row.status !== 'signed') return null
  const days = typeof row.days === 'number' && Number.isFinite(row.days) ? Math.round(row.days) : 0
  const schedule = text(row.schedule_words) || (days > 0 ? `+${days} ${days === 1 ? 'day' : 'days'}` : '')
  return { kind: 'change_order_signed', changeId: id, what: firstLine(row.description), scheduleImpact: schedule || null, by: row.answered_how === 'portal' ? 'customer' : 'office' }
}

/**
 * The facts of an answered RFI (`gc_rfis`): its number, the answer, the person of ours who asked, and the work it
 * held (`labels`, the held scope lines in their own words). Null for a question with no answer yet.
 */
export function rfiAnsweredFacts(row: { id?: unknown; number?: unknown; answer_text?: unknown; answered_on?: unknown; recorded_by?: unknown } | null | undefined, labels: ReadonlyArray<unknown> = []): RfiAnsweredFacts | null {
  const id = text(row?.id)
  if (!row || !id || !text(row.answered_on) || !text(row.answer_text)) return null
  const held = [...new Set(labels.map(text).filter(Boolean))]
  const clears = held.length <= 1 ? (held[0] ?? '') : `${held.slice(0, -1).join(', ')} and ${held[held.length - 1] ?? ''}`
  return { kind: 'rfi_answered', changeId: id, number: typeof row.number === 'number' ? row.number : null, answer: text(row.answer_text), askedBy: text(row.recorded_by) || null, clears: clears || null }
}

/** The Pipeline job a GC project bills, whose people are ours to tell; null for a project that bills none. */
async function projectJob(admin: any, projectId: string): Promise<{ jobId: string | null } | DoorRefusal> {
  const { data, error } = await admin.from('gc_projects').select('project_id, billing_job_id').eq('project_id', projectId).maybeSingle()
  if (error) return { error: `Could not read the project: ${error.message}`, status: 500 }
  return { jobId: text(data?.billing_job_id) || null }
}

/** Once for a job, then the tell: the same rule every kind keeps. */
async function tellOnce(admin: any, jobId: string, facts: JobChangeFacts, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void }): Promise<DoorAnswer | DoorRefusal> {
  const before = await admin.from('job_change_receipts').select('id').eq('change_kind', facts.kind).eq('change_id', facts.changeId).eq('job_id', jobId).limit(1)
  if (before.error) return { error: `Could not read who was told: ${before.error.message}`, status: 500 }
  if ((before.data ?? []).length > 0) return { ...NOBODY, already: true }
  return answerOf(await notifyJobChange(admin, { jobId, facts, madeBy: callerId, now: opts.now, log: opts.log ?? console.error }, sendTo))
}

const NO_PIPELINE_JOB = 'The project bills no Pipeline job, so nobody of ours is on it to tell.'

/**
 * The owner's change order the GC desk just recorded as signed: tells the people on the project's Pipeline job, once.
 * Refuses a row that is not there and one that is not signed. A declined one is never told.
 */
export async function tellOfGcChangeOrderSigned(admin: any, changeOrderId: string, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void } = {}): Promise<DoorAnswer | DoorRefusal> {
  const { data: row, error } = await admin.from('gc_change_orders').select('id, project_id, status, description, schedule_words, days, answered_how').eq('id', changeOrderId).maybeSingle()
  if (error) return { error: `Could not read the change order: ${error.message}`, status: 500 }
  if (!row) return { error: 'No change order with that id', status: 404 }
  const facts = gcChangeOrderSignedFacts(row)
  if (!facts) return { error: 'The customer has not signed this change order', status: 409 }
  const job = await projectJob(admin, text(row.project_id))
  if ('error' in job) return job
  if (!job.jobId) return { ...NOBODY, why: NO_PIPELINE_JOB }
  return tellOnce(admin, job.jobId, facts, callerId, sendTo, opts)
}

/**
 * An RFI the GC desk just recorded the answer to: tells the people on the project's Pipeline job, once. The person of
 * ours who asked reads that the question was theirs. Refuses a question that is not there and one with no answer.
 */
export async function tellOfRfiAnswered(admin: any, rfiId: string, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void } = {}): Promise<DoorAnswer | DoorRefusal> {
  const { data: row, error } = await admin.from('gc_rfis').select('id, project_id, number, answer_text, answered_on, recorded_by').eq('id', rfiId).maybeSingle()
  if (error) return { error: `Could not read the question: ${error.message}`, status: 500 }
  if (!row) return { error: 'No RFI with that id', status: 404 }
  if (!text(row.answered_on) || !text(row.answer_text)) return { error: 'That question is not answered yet', status: 409 }
  const job = await projectJob(admin, text(row.project_id))
  if ('error' in job) return job
  if (!job.jobId) return { ...NOBODY, why: NO_PIPELINE_JOB }

  // The work the answer lets run, in the held lines' own words. A read that fails says less, and still tells.
  let labels: unknown[] = []
  const holds = await admin.from('gc_rfi_holds').select('scope_item_id').eq('rfi_id', rfiId)
  const itemIds = ((holds.data ?? []) as { scope_item_id?: unknown }[]).map((h) => text(h.scope_item_id)).filter(Boolean)
  if (!holds.error && itemIds.length > 0) {
    const items = await admin.from('gc_scope_items').select('id, label, position').in('id', itemIds).order('position', { ascending: true })
    if (!items.error) labels = ((items.data ?? []) as { label?: unknown }[]).map((i) => i.label)
  }
  const facts = rfiAnsweredFacts(row, labels)
  if (!facts) return { error: 'That question is not answered yet', status: 409 }
  return tellOnce(admin, job.jobId, facts, callerId, sendTo, opts)
}

/** The tell for each kind of change the door takes. */
export async function tellOfChange(admin: any, ask: DoorAsk, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void } = {}): Promise<DoorAnswer | DoorRefusal> {
  if (ask.kind === 'gc_change_order_signed') return tellOfGcChangeOrderSigned(admin, ask.id, callerId, sendTo, opts)
  if (ask.kind === 'rfi_answered') return tellOfRfiAnswered(admin, ask.id, callerId, sendTo, opts)
  return tellOfChangeOrderOnJob(admin, ask.id, callerId, sendTo, opts)
}
