/**
 * A change on a job tells the job's people (punch list #494, PR 2). The one sender behind every change that reaches a
 * crew: it reads the job's team, this week's schedule blocks and the accounts they name with the service key, asks
 * `onTheJob` who to tell and `changePushWords` what each reads (both from the mirrored copy, so the screens count the
 * same people), leaves out anyone who still owes the job a paper (`recipientsNotShut`), and pushes through each
 * person's **Push me** hours (`sendPushHonouringHours`), which writes the sent and the held rows. A person who set no
 * hours is read as 6 AM to 8 PM (`quietHours.ts`), so no change pushes a phone at night.
 *
 * Every person a push was built for keeps one row of `job_change_receipts` (PR 3): the words they were told and what
 * became of the push, a person held, a person with no device and a person who owes the job a paper included. That row
 * is what holds the change on the job until they press **I saw it**, and what the office counts. A second run of the
 * same change adds nothing and takes no press back.
 *
 * The first event is a change order the customer signed: `accept-estimate` calls `notifyChangeOrderSigned` after the
 * signature is kept. A change order names no job at that instant: the office puts it on one afterwards (**Put on
 * job**, `apply_estimate_to_job`, which takes a signed paper only). So the job is the one job made from the change
 * order's bid (`theBidsOneJob`, the rule **Put on job** offers in one press); a bid with no job or with several tells
 * nobody here, since nobody can say whose work changed until a person picks. Best effort by design: a failed read is logged and tells nobody, and it never fails the caller,
 * since the signature is the act. The sender is handed in (`webPushSender` in `webPushSend.ts`), so this file imports
 * no `web-push` and `src/lib/jobChanges/jobChangeNotify.test.ts` runs it.
 *
 * A change on a GC project also reaches the project's own people (`notifyProjectChange`, the person's pick of
 * 2026-12-10): its superintendents, its project manager and anyone the caller adds, such as the person who asked an
 * RFI. They are on no job, so their receipt names the project, no paper is owed, and the tap lands on the Dashboard.
 */
// deno-lint-ignore-file no-explicit-any
import { todayYmdInAppTz } from './appTimeZone.ts'
import { changePushes, type ChangeOrderSignedFacts, type JobChangeFacts } from './gcKernels/lib/jobChanges/changePushWords.ts'
import { changeReceiptRows, projectChangeReceiptRows, type ChangeReceiptRow } from './gcKernels/lib/jobChanges/changeReceipts.ts'
import { onTheJob, onTheJobWeek, type OnTheJobLeftOut } from './gcKernels/lib/jobChanges/onTheJob.ts'
import { withQuietHours } from './gcKernels/lib/jobChanges/quietHours.ts'
import { recipientsNotShut } from './jobPapersLock.ts'
import { loadPushHours, sendPushHonouringHours, type PushToPerson } from './pushHoursSend.ts'

export interface JobChangeNotifyArgs {
  jobId: string
  facts: JobChangeFacts
  /** The person of ours who made the change, when one did: they are not told. */
  madeBy?: string | null
  /** People told of this change already, on another job of the same project: they are not told again. */
  skip?: ReadonlyArray<string>
  /** The instant it is read at; now when not given. */
  now?: Date
  /** Where a failed read is said; `console.error` when not given. */
  log?: (message: string) => void
}

export interface JobChangeNotifyResult {
  /** The people on the job the change is for, before the papers lock and the hours. */
  people: string[]
  /** The people whose devices took the push, at least one each. */
  sent: string[]
  /** The people held for their hours: a row each, no push. */
  held: string[]
  /** The people on with no device that took it. */
  noDevice: string[]
  /** The people left out because they still owe the job a paper. */
  papersOwed: string[]
  /** The names on the job that were not told, each with why. */
  leftOut: OnTheJobLeftOut[]
  /** Pushes delivered, one a device. */
  devices: number
  /** The receipt rows handed to `job_change_receipts`, one a person a push was built for; 0 when the write failed. */
  receipts: number
}

const EMPTY: JobChangeNotifyResult = { people: [], sent: [], held: [], noDevice: [], papersOwed: [], leftOut: [], devices: 0, receipts: 0 }

/** The table's own rule of once for a change and a person: a second run of the same change adds nothing. */
const RECEIPT_ONCE = 'change_kind,change_id,user_id'

/**
 * Keeps the receipt of one change: a row for each person a push was built for, with the words of their own push and
 * what became of it. Best effort, as the send is: a failed write is logged and answers 0, and the change is still
 * told.
 */
async function keepReceipts(admin: any, rows: ChangeReceiptRow[], log: (message: string) => void): Promise<number> {
  if (rows.length === 0) return 0
  try {
    const { error } = await admin.from('job_change_receipts').upsert(rows, { onConflict: RECEIPT_ONCE, ignoreDuplicates: true })
    if (error) {
      log(`jobChangeNotify: job_change_receipts write error, no receipt kept: ${error.message}`)
      return 0
    }
    return rows.length
  } catch (e) {
    log(`jobChangeNotify: job_change_receipts write failed, no receipt kept: ${e instanceof Error ? e.message : String(e)}`)
    return 0
  }
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/**
 * The facts of a signed change order off its `estimates` row: what changed is the title, else the first line of the
 * description; the schedule words are the row's own. The job is the one the row names, else `bidJobId`, the one job
 * made from its bid. Null for a row that is not a change order, and for one with neither job.
 */
export function changeOrderSignedFacts(
  row: { id?: unknown; doc_kind?: unknown; job_ledger_id?: unknown; title?: unknown; change_order_fields?: unknown } | null | undefined,
  bidJobId?: string | null,
): { jobId: string; facts: ChangeOrderSignedFacts } | null {
  if (!row || row.doc_kind !== 'change_order') return null
  const id = text(row.id)
  const jobId = text(row.job_ledger_id) || text(bidJobId)
  if (!id || !jobId) return null
  const fields = row.change_order_fields && typeof row.change_order_fields === 'object' && !Array.isArray(row.change_order_fields) ? (row.change_order_fields as Record<string, unknown>) : {}
  const firstLine = text(fields.description_of_change).split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? ''
  return { jobId, facts: { kind: 'change_order_signed', changeId: id, what: text(row.title) || firstLine, scheduleImpact: text(fields.impact_on_schedule) || null } }
}

/**
 * The job a signed change order's people are on before the office puts it on one: the bid's job when the bid has
 * exactly one, as **Put on job** offers it in one press (`putOnJobPlan`). Null for none and for several.
 */
export function theBidsOneJob(jobIds: ReadonlyArray<unknown>): string | null {
  const ids = [...new Set(jobIds.map(text).filter(Boolean))]
  return ids.length === 1 ? (ids[0] as string) : null
}

/** Tells the job's people of one change. Resolves to who was told and who was not; never throws. */
export async function notifyJobChange(admin: any, args: JobChangeNotifyArgs, sendTo: PushToPerson | null): Promise<JobChangeNotifyResult> {
  const log = args.log ?? console.error
  try {
    const now = args.now ?? new Date()
    const todayYmd = todayYmdInAppTz(now)
    const week = onTheJobWeek(todayYmd)
    const [jobRead, teamRead, blocksRead] = await Promise.all([
      admin.from('jobs_ledger').select('id, job_name').eq('id', args.jobId).maybeSingle(),
      admin.from('jobs_ledger_team_members').select('user_id, created_at').eq('job_id', args.jobId).order('created_at', { ascending: true }),
      week
        ? admin.from('job_schedule_blocks').select('assignee_user_id, work_date').eq('job_id', args.jobId).gte('work_date', week.firstDay).lte('work_date', week.lastDay)
        : Promise.resolve({ data: [], error: null }),
    ])
    for (const [name, read] of [['jobs_ledger', jobRead], ['jobs_ledger_team_members', teamRead], ['job_schedule_blocks', blocksRead]] as const) {
      if (read.error) {
        log(`jobChangeNotify: ${name} read error, nobody told: ${read.error.message}`)
        return { ...EMPTY }
      }
    }
    if (!jobRead.data) {
      log(`jobChangeNotify: job ${args.jobId} not found, nobody told`)
      return { ...EMPTY }
    }
    const team = (teamRead.data ?? []) as { user_id: string | null }[]
    const blocks = (blocksRead.data ?? []) as { assignee_user_id: string | null; work_date: string | null }[]
    // A moved day is for the people it moves, on the team or not: one who lost their only day here is on no block of
    // this week, and one who gained a day next week is on none yet.
    const moved = args.facts.kind === 'day_moved' ? args.facts.moves.map((m) => m.userId) : []
    const ids = [...new Set([...team.map((m) => m.user_id), ...blocks.map((b) => b.assignee_user_id), ...moved].filter((id): id is string => typeof id === 'string' && id !== ''))]
    if (ids.length === 0) return { ...EMPTY }
    const usersRead = await admin.from('users').select('id, name, role, archived_at, is_digital_twin').in('id', ids)
    if (usersRead.error) {
      log(`jobChangeNotify: users read error, nobody told: ${usersRead.error.message}`)
      return { ...EMPTY }
    }

    const on = onTheJob({ team: [...team, ...moved.map((user_id) => ({ user_id }))], blocks, users: usersRead.data ?? [], todayYmd, madeBy: args.madeBy })
    const skip = new Set(args.skip ?? [])
    const people = on.people.filter((p) => !skip.has(p.userId))
    const leftOut = on.leftOut
    const pushes = changePushes(args.facts, { id: args.jobId, name: jobRead.data.job_name ?? null }, people, todayYmd)
    const result: JobChangeNotifyResult = { ...EMPTY, people: people.map((p) => p.userId), sent: [], held: [], noDevice: [], papersOwed: [], leftOut, receipts: 0 }
    if (pushes.length === 0) return result

    // Nothing between 8 pm and 6 am: a person who set no Push me hours is read as 6 AM to 8 PM for a change.
    const hours = withQuietHours(await loadPushHours(admin, log), result.people)
    for (const push of pushes) {
      // Papers before a job opens: the push names the job, so a person who still owes it a paper is left out.
      const userIds = await recipientsNotShut(admin, args.jobId, push.userIds)
      result.papersOwed.push(...push.userIds.filter((id) => !userIds.includes(id)))
      if (userIds.length === 0) continue
      const went = await sendPushHonouringHours(admin, { ...push, userIds }, sendTo, { now: now.toISOString(), hours, log })
      result.sent.push(...went.sent)
      result.held.push(...went.held.map((h) => h.userId))
      result.noDevice.push(...went.noDevice)
      result.devices += went.devices
    }
    result.receipts = await keepReceipts(admin, changeReceiptRows(args.jobId, args.facts, pushes, result), log)
    return result
  } catch (e) {
    log(`jobChangeNotify: failed, nobody told: ${e instanceof Error ? e.message : String(e)}`)
    return { ...EMPTY }
  }
}

export interface ProjectChangeNotifyArgs {
  projectId: string
  facts: JobChangeFacts
  /** The person of ours who made the change, when one did: they are not told. */
  madeBy?: string | null
  /** People of ours to tell beside the project's superintendents and its manager: the person who asked an RFI. */
  also?: ReadonlyArray<string | null | undefined>
  /** People told of this change already, on a job of the project: they are not told again. */
  skip?: ReadonlyArray<string>
  now?: Date
  log?: (message: string) => void
}

/**
 * Tells a GC project's own people of one change: its superintendents (`project_superintendents`, and the one the
 * project's row names), its project manager and the people in `also`. They are on no job, so no paper is owed, the
 * words name the project, the tap lands on the Dashboard and each receipt names the project. Resolves to who was
 * told and who was not; never throws.
 */
export async function notifyProjectChange(admin: any, args: ProjectChangeNotifyArgs, sendTo: PushToPerson | null): Promise<JobChangeNotifyResult> {
  const log = args.log ?? console.error
  try {
    const now = args.now ?? new Date()
    const todayYmd = todayYmdInAppTz(now)
    const [projectRead, gcRead, supersRead] = await Promise.all([
      admin.from('projects').select('id, name').eq('id', args.projectId).maybeSingle(),
      admin.from('gc_projects').select('project_id, project_manager_user_id, superintendent_user_id').eq('project_id', args.projectId).maybeSingle(),
      admin.from('project_superintendents').select('project_id, superintendent_id').eq('project_id', args.projectId),
    ])
    for (const [name, read] of [['projects', projectRead], ['gc_projects', gcRead], ['project_superintendents', supersRead]] as const) {
      if (read.error) {
        log(`jobChangeNotify: ${name} read error, nobody on the project told: ${read.error.message}`)
        return { ...EMPTY }
      }
    }
    if (!gcRead.data) {
      log(`jobChangeNotify: GC project ${args.projectId} not found, nobody told`)
      return { ...EMPTY }
    }
    const supers = ((supersRead.data ?? []) as { superintendent_id: string | null }[]).map((r) => r.superintendent_id)
    const skip = new Set(args.skip ?? [])
    // The superintendents first, then the manager, then the people the caller adds: the order the receipts keep.
    const ids = [...new Set([...supers, gcRead.data.superintendent_user_id, gcRead.data.project_manager_user_id, ...(args.also ?? [])].map(text).filter(Boolean))].filter((id) => !skip.has(id))
    if (ids.length === 0) return { ...EMPTY }
    const usersRead = await admin.from('users').select('id, name, role, archived_at, is_digital_twin').in('id', ids)
    if (usersRead.error) {
      log(`jobChangeNotify: users read error, nobody on the project told: ${usersRead.error.message}`)
      return { ...EMPTY }
    }

    const { people, leftOut } = onTheJob({ team: ids.map((user_id) => ({ user_id })), blocks: [], users: usersRead.data ?? [], todayYmd, madeBy: args.madeBy })
    const pushes = changePushes(args.facts, { id: args.projectId, name: text(projectRead.data?.name) || null, onProject: true }, people, todayYmd)
    const result: JobChangeNotifyResult = { ...EMPTY, people: people.map((p) => p.userId), sent: [], held: [], noDevice: [], papersOwed: [], leftOut, receipts: 0 }
    if (pushes.length === 0) return result

    const hours = withQuietHours(await loadPushHours(admin, log), result.people)
    for (const push of pushes) {
      const went = await sendPushHonouringHours(admin, push, sendTo, { now: now.toISOString(), hours, log })
      result.sent.push(...went.sent)
      result.held.push(...went.held.map((h) => h.userId))
      result.noDevice.push(...went.noDevice)
      result.devices += went.devices
    }
    result.receipts = await keepReceipts(admin, projectChangeReceiptRows(args.projectId, args.facts, pushes, result), log)
    return result
  } catch (e) {
    log(`jobChangeNotify: failed, nobody on the project told: ${e instanceof Error ? e.message : String(e)}`)
    return { ...EMPTY }
  }
}

/**
 * A change order the customer just signed: reads its row and tells the people on its job. The job is the one the row
 * names, else the one job made from its bid. Null when the row is not a change order, or when neither names one job,
 * and then nobody is told.
 */
export async function notifyChangeOrderSigned(admin: any, estimateId: string, sendTo: PushToPerson | null, opts: { now?: Date; log?: (message: string) => void } = {}): Promise<JobChangeNotifyResult | null> {
  const log = opts.log ?? console.error
  try {
    const { data, error } = await admin.from('estimates').select('id, doc_kind, job_ledger_id, bid_id, title, change_order_fields').eq('id', estimateId).maybeSingle()
    if (error) {
      log(`jobChangeNotify: estimates read error, nobody told: ${error.message}`)
      return null
    }
    if (!data || data.doc_kind !== 'change_order') return null
    let bidJobId: string | null = null
    const bidId = text(data.bid_id)
    if (!text(data.job_ledger_id) && bidId) {
      // Two rows are enough to tell one job from several.
      const jobsRead = await admin.from('jobs_ledger').select('id').eq('bid_id', bidId).order('created_at', { ascending: true }).limit(2)
      if (jobsRead.error) {
        log(`jobChangeNotify: jobs_ledger read error, nobody told: ${jobsRead.error.message}`)
        return null
      }
      bidJobId = theBidsOneJob(((jobsRead.data ?? []) as { id?: unknown }[]).map((j) => j.id))
    }
    const signed = changeOrderSignedFacts(data, bidJobId)
    if (!signed) return null
    return await notifyJobChange(admin, { jobId: signed.jobId, facts: signed.facts, now: opts.now, log }, sendTo)
  } catch (e) {
    log(`jobChangeNotify: failed, nobody told: ${e instanceof Error ? e.message : String(e)}`)
    return null
  }
}
