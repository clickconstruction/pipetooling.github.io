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
 * `gc_answer_change_order`), and an RFI's answer (`gc_answer_rfi`). Each tells the project's own people (the person's
 * pick of 2026-12-10): its superintendents, its project manager and, for an RFI, the person of ours who asked, with
 * the people on every crew job under the project. The job a project bills is billing-only, which nobody joins, so
 * telling that job alone told nobody.
 *
 * A moved day goes through it too (PR 4, the owner's picks 4-1a to 4-3a): the schedule's write helpers call it after a
 * saved move, and the door reads the move back from `schedule_block_events`. Only the people whose own days changed
 * are told.
 *
 * The owner's own signature in their portal tells the same people the same way: `submit-portal-request` calls
 * `tellOfGcChangeOrderSigned` with no caller, and the words then say the customer signed.
 *
 * Imported by `notify-job-change` and `submit-portal-request`. The sender is handed in, so this file imports no
 * `web-push` and `src/lib/jobChanges/jobChangeDoor.test.ts` runs it over a canned client.
 */
// deno-lint-ignore-file no-explicit-any
import { todayYmdInAppTz } from './appTimeZone.ts'
import type { ChangeOrderSignedFacts, DayMovedFacts, JobChangeFacts, ReaderDayMove, RfiAnsweredFacts } from './gcKernels/lib/jobChanges/changePushWords.ts'
import { daysFrom, isYmd } from './gcKernels/lib/jobChanges/days.ts'
import { changeOrderSignedFacts, notifyJobChange, notifyProjectChange, type JobChangeNotifyResult } from './jobChangeNotify.ts'
import type { PushToPerson } from './pushHoursSend.ts'

/** The kinds of change a caller may ask the door to tell. Each is read back from its own record. */
export const DOOR_KINDS = ['change_order_signed', 'gc_change_order_signed', 'rfi_answered', 'day_moved'] as const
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

/**
 * The roles that make each kind of change. A moved day names none: the schedule's own ledger holds every move with
 * the person who made it, and the door tells only of a move the caller made, so the ledger is the proof.
 */
const MAY_TELL: Record<DoorKind, readonly string[] | null> = {
  change_order_signed: OFFICE_TEAM,
  gc_change_order_signed: OFFICE_TEAM,
  rfi_answered: OFFICE_TEAM,
  day_moved: null,
}

/** True when a person of this role may ask the door to tell a job's people of this kind of change. */
export function doorRoleMay(role: string | null | undefined, kind: DoorKind): boolean {
  if (typeof role !== 'string' || !role) return false
  const roles = MAY_TELL[kind]
  return roles === null || roles.includes(role)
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

/** Once for a job, then the tell: the same rule every kind keeps. */
async function tellOnce(admin: any, jobId: string, facts: JobChangeFacts, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void }): Promise<DoorAnswer | DoorRefusal> {
  const before = await admin.from('job_change_receipts').select('id').eq('change_kind', facts.kind).eq('change_id', facts.changeId).eq('job_id', jobId).limit(1)
  if (before.error) return { error: `Could not read who was told: ${before.error.message}`, status: 500 }
  if ((before.data ?? []).length > 0) return { ...NOBODY, already: true }
  return answerOf(await notifyJobChange(admin, { jobId, facts, madeBy: callerId, now: opts.now, log: opts.log ?? console.error }, sendTo))
}

const NOBODY_ON_PROJECT = 'Nobody of ours is named on this project to tell.'

/** The most Pipeline jobs of one project the door reads: far more than a project has. */
const PROJECT_JOBS_LIMIT = 50

/**
 * A change on a GC project, told once: first the people on each Pipeline job under the project that takes a crew,
 * then the project's own people (its superintendents, its project manager and `also`). A job told before is told
 * nothing again, a person told on one job is not told on the next, and the project's own people are told once. The
 * receipts of the change say who was told: a row with no job is one of the project's own people.
 */
async function tellOfProjectChange(admin: any, projectId: string, facts: JobChangeFacts, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void }, also: ReadonlyArray<string | null | undefined> = []): Promise<DoorAnswer | DoorRefusal> {
  const gc = await admin.from('gc_projects').select('project_id, billing_job_id').eq('project_id', projectId).maybeSingle()
  if (gc.error) return { error: `Could not read the project: ${gc.error.message}`, status: 500 }
  const jobsRead = await admin.from('jobs_ledger').select('id, billing_only').eq('project_id', projectId).order('created_at', { ascending: true }).limit(PROJECT_JOBS_LIMIT)
  if (jobsRead.error) return { error: `Could not read the project's jobs: ${jobsRead.error.message}`, status: 500 }
  // A billing-only job takes no crew. The job the project bills is read too: a combine may have made it a crew job.
  const crewJobs = ((jobsRead.data ?? []) as { id?: unknown; billing_only?: unknown }[]).filter((j) => j.billing_only !== true).map((j) => text(j.id))
  const jobIds = [...new Set([text(gc.data?.billing_job_id), ...crewJobs].filter(Boolean))]

  const before = await admin.from('job_change_receipts').select('job_id, user_id').eq('change_kind', facts.kind).eq('change_id', facts.changeId)
  if (before.error) return { error: `Could not read who was told: ${before.error.message}`, status: 500 }
  const rows = (before.data ?? []) as { job_id?: unknown; user_id?: unknown }[]
  const told = new Set(rows.map((r) => text(r.user_id)).filter(Boolean))
  const jobsTold = new Set(rows.map((r) => text(r.job_id)).filter(Boolean))
  const projectTold = rows.some((r) => !text(r.job_id))

  const log = opts.log ?? console.error
  const sum = { people: 0, told: 0, pushed: 0, held: 0 }
  const add = (result: JobChangeNotifyResult) => {
    sum.people += result.people.length
    sum.told += result.receipts
    sum.pushed += result.sent.length
    sum.held += result.held.length
    for (const id of result.people) told.add(id)
  }
  for (const jobId of jobIds) {
    if (jobsTold.has(jobId)) continue
    add(await notifyJobChange(admin, { jobId, facts, madeBy: callerId, skip: [...told], now: opts.now, log }, sendTo))
  }
  if (!projectTold) add(await notifyProjectChange(admin, { projectId, facts, madeBy: callerId, also, skip: [...told], now: opts.now, log }, sendTo))

  if (sum.people > 0) return { success: true, told: sum.told, pushed: sum.pushed, held: sum.held, already: false }
  if (projectTold || jobsTold.size > 0) return { ...NOBODY, already: true }
  return { ...NOBODY, why: NOBODY_ON_PROJECT }
}

/**
 * The owner's change order the GC desk just recorded as signed: tells the project's people, once.
 * Refuses a row that is not there and one that is not signed. A declined one is never told.
 */
export async function tellOfGcChangeOrderSigned(admin: any, changeOrderId: string, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void } = {}): Promise<DoorAnswer | DoorRefusal> {
  const { data: row, error } = await admin.from('gc_change_orders').select('id, project_id, status, description, schedule_words, days, answered_how').eq('id', changeOrderId).maybeSingle()
  if (error) return { error: `Could not read the change order: ${error.message}`, status: 500 }
  if (!row) return { error: 'No change order with that id', status: 404 }
  const facts = gcChangeOrderSignedFacts(row)
  if (!facts) return { error: 'The customer has not signed this change order', status: 409 }
  return tellOfProjectChange(admin, text(row.project_id), facts, callerId, sendTo, opts)
}

/**
 * An RFI the GC desk just recorded the answer to: tells the project's people, once. The person of ours who asked is
 * told with them, and reads that the question was theirs. Refuses a question that is not there and one with no answer.
 */
export async function tellOfRfiAnswered(admin: any, rfiId: string, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void } = {}): Promise<DoorAnswer | DoorRefusal> {
  const { data: row, error } = await admin.from('gc_rfis').select('id, project_id, number, answer_text, answered_on, recorded_by').eq('id', rfiId).maybeSingle()
  if (error) return { error: `Could not read the question: ${error.message}`, status: 500 }
  if (!row) return { error: 'No RFI with that id', status: 404 }
  if (!text(row.answered_on) || !text(row.answer_text)) return { error: 'That question is not answered yet', status: 409 }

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
  return tellOfProjectChange(admin, text(row.project_id), facts, callerId, sendTo, opts, [facts.askedBy])
}

// ---------------------------------------------------------------------------------------------
// A moved day (PR 4). The caller hands a block's id, or its linked group's. The door reads the move back from
// `schedule_block_events`, the ledger a trigger keeps of every write, so a caller cannot make up a move.

/** How far back the door reads a caller's own moves: a tell follows its move at once. */
export const DAY_MOVE_FRESH_MS = 10 * 60 * 1000
/** A move tells when the day it left or the day it reached is from today through this many days out. */
export const DAY_MOVE_DAYS_OUT = 7

/** Where a block sat: whose day it was, and which day. */
export interface BlockPlace {
  userId: string
  day: string
}

const placeOf = (v: unknown): BlockPlace | null => {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  const userId = text(o?.assignee_user_id)
  const day = text(o?.work_date)
  return userId && isYmd(day) ? { userId, day } : null
}

/**
 * What a run of saved moves of one block comes to: where it sat before the first, and where it sits after the last.
 * A drag there and back comes to nothing. Null when the rows say no place, or when the person and the day are the
 * same at both ends, which is also a change of hours alone.
 */
export function netBlockMove(events: ReadonlyArray<{ old?: unknown; new?: unknown }>): { from: BlockPlace; to: BlockPlace } | null {
  const first = events[0]
  const last = events[events.length - 1]
  if (!first || !last) return null
  const from = placeOf(first.old)
  const to = placeOf(last.new)
  if (!from || !to) return null
  return from.userId === to.userId && from.day === to.day ? null : { from, to }
}

/** True for a day from today through `DAY_MOVE_DAYS_OUT` days out. */
export function dayIsSoon(day: string, todayYmd: string): boolean {
  const off = daysFrom(todayYmd, day)
  return off !== null && off >= 0 && off <= DAY_MOVE_DAYS_OUT
}

/**
 * Whose own days a move changes, and how (the owner's pick 4-1a). The person whose day it was loses that day, and the
 * person whose day it now is gains the new one. `others` are the job's other blocks: a person who still has another
 * block on the job that day did not lose the day, and one who already had one did not gain it. A move with neither
 * day soon tells nobody.
 */
export function dayMovesOf(move: { from: BlockPlace; to: BlockPlace }, others: ReadonlyArray<{ assignee_user_id?: unknown; work_date?: unknown }>, todayYmd: string): ReaderDayMove[] {
  const { from, to } = move
  const alsoThere = (place: BlockPlace) => others.some((b) => text(b.assignee_user_id) === place.userId && text(b.work_date) === place.day)
  const lost = alsoThere(from) ? null : from.day
  const gained = alsoThere(to) ? null : to.day
  if (from.userId === to.userId) {
    if (!dayIsSoon(from.day, todayYmd) && !dayIsSoon(to.day, todayYmd)) return []
    return lost || gained ? [{ userId: to.userId, was: lost, now: gained }] : []
  }
  const moves: ReaderDayMove[] = []
  if (lost && dayIsSoon(lost, todayYmd)) moves.push({ userId: from.userId, was: lost, now: null })
  if (gained && dayIsSoon(gained, todayYmd)) moves.push({ userId: to.userId, was: null, now: gained })
  return moves
}

type BlockRow = { id?: unknown; job_id?: unknown; assignee_user_id?: unknown; work_date?: unknown }

/** One block's own moves by this caller, told to the people whose days they change. */
async function tellOfBlockMoved(admin: any, block: BlockRow, callerId: string, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void }): Promise<DoorAnswer | DoorRefusal> {
  const blockId = text(block.id)
  const jobId = text(block.job_id)
  if (!jobId) return { ...NOBODY, why: 'The block is on no job.' }
  const now = opts.now ?? new Date()

  // The caller's own moves of this block, the newest run of them: the ones made after its people were last told.
  const since = new Date(now.getTime() - DAY_MOVE_FRESH_MS).toISOString()
  const [eventsRead, toldRead] = await Promise.all([
    admin.from('schedule_block_events').select('id, change, old, new, occurred_at').eq('block_id', blockId).eq('actor_user_id', callerId).in('change', ['moved', 'reassigned']).gte('occurred_at', since).order('id', { ascending: true }),
    admin.from('job_change_receipts').select('told_at').eq('change_kind', 'day_moved').eq('change_id', blockId).order('told_at', { ascending: false }).limit(1),
  ])
  if (eventsRead.error) return { error: `Could not read the move: ${eventsRead.error.message}`, status: 500 }
  if (toldRead.error) return { error: `Could not read who was told: ${toldRead.error.message}`, status: 500 }
  const lastTold = text((toldRead.data ?? [])[0]?.told_at)
  const events = ((eventsRead.data ?? []) as { old?: unknown; new?: unknown; occurred_at?: unknown }[]).filter((e) => !lastTold || Date.parse(text(e.occurred_at)) > Date.parse(lastTold))
  if (events.length === 0) return lastTold ? { ...NOBODY, already: true } : { ...NOBODY, why: 'The schedule holds no move of this block by you in the last ten minutes.' }
  const net = netBlockMove(events)
  if (!net) return { ...NOBODY, why: 'Nobody’s day changed.' }

  const todayYmd = todayYmdInAppTz(now)
  const othersRead = await admin.from('job_schedule_blocks').select('id, assignee_user_id, work_date').eq('job_id', jobId).in('assignee_user_id', [...new Set([net.from.userId, net.to.userId])]).in('work_date', [...new Set([net.from.day, net.to.day])])
  if (othersRead.error) return { error: `Could not read the job’s schedule: ${othersRead.error.message}`, status: 500 }
  const others = ((othersRead.data ?? []) as BlockRow[]).filter((b) => text(b.id) !== blockId)
  const moves = dayMovesOf(net, others, todayYmd)
  if (moves.length === 0) return { ...NOBODY, why: 'Nobody’s day in the next seven days changed.' }

  // One receipt a block and a person: the words of an older move of this block give way to this one's.
  const gone = await admin.from('job_change_receipts').delete().eq('change_kind', 'day_moved').eq('change_id', blockId).in('user_id', moves.map((m) => m.userId))
  if (gone.error) return { error: `Could not clear the older move: ${gone.error.message}`, status: 500 }
  const facts: DayMovedFacts = { kind: 'day_moved', changeId: blockId, moves }
  return answerOf(await notifyJobChange(admin, { jobId, facts, madeBy: callerId, now: opts.now, log: opts.log ?? console.error }, sendTo))
}

/**
 * A day the caller just moved on the schedule: `id` is the block's, or its linked group's, and every block of a group
 * is told for by itself. Tells only the people whose own days changed, the caller left out. A new block and a removed
 * one tell nobody: the ledger keeps them as `added` and `removed`, and the door reads `moved` and `reassigned` alone.
 */
export async function tellOfDayMoved(admin: any, id: string, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void } = {}): Promise<DoorAnswer | DoorRefusal> {
  if (!callerId) return { error: 'A moved day is told by the person who moved it', status: 400 }
  const cols = 'id, job_id, assignee_user_id, work_date'
  const own = await admin.from('job_schedule_blocks').select(cols).eq('id', id).limit(1)
  if (own.error) return { error: `Could not read the block: ${own.error.message}`, status: 500 }
  let blocks = (own.data ?? []) as BlockRow[]
  if (blocks.length === 0) {
    const group = await admin.from('job_schedule_blocks').select(cols).eq('shared_block_group_id', id).order('id', { ascending: true })
    if (group.error) return { error: `Could not read the block: ${group.error.message}`, status: 500 }
    blocks = (group.data ?? []) as BlockRow[]
  }
  if (blocks.length === 0) return { error: 'No block of the schedule with that id', status: 404 }

  const sum: DoorAnswer = { ...NOBODY }
  let why: string | undefined
  let already = true
  for (const block of blocks) {
    const one = await tellOfBlockMoved(admin, block, callerId, sendTo, opts)
    if ('error' in one) return one
    sum.told += one.told
    sum.pushed += one.pushed
    sum.held += one.held
    if (!one.already) already = false
    why = why ?? one.why
  }
  if (sum.told > 0) return sum
  return already ? { ...sum, already: true } : { ...sum, why }
}

/** The tell for each kind of change the door takes. */
export async function tellOfChange(admin: any, ask: DoorAsk, callerId: string | null, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void } = {}): Promise<DoorAnswer | DoorRefusal> {
  if (ask.kind === 'gc_change_order_signed') return tellOfGcChangeOrderSigned(admin, ask.id, callerId, sendTo, opts)
  if (ask.kind === 'rfi_answered') return tellOfRfiAnswered(admin, ask.id, callerId, sendTo, opts)
  if (ask.kind === 'day_moved') return tellOfDayMoved(admin, ask.id, callerId, sendTo, opts)
  return tellOfChangeOrderOnJob(admin, ask.id, callerId, sendTo, opts)
}
