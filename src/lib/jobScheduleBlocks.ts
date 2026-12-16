import { supabase } from './supabase'
import type { Database } from '../types/database'
import { scheduleFormatTimeHm, pgTimeToMinutes } from './jobScheduleChicago'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import type { JobTold } from './jobChanges/tellJob'
import { tellJobOfChange } from './jobChanges/tellJobIo'

export type JobScheduleBlockRow =
  Database['public']['Tables']['job_schedule_blocks']['Row']

/** Team row + joined user name (matches Jobs loadJobs embed). */
type JobsLedgerTeamMemberEmbed = Pick<
  Database['public']['Tables']['jobs_ledger_team_members']['Row'],
  'user_id'
> & {
  users: { name: string } | null
}

export type ScheduleTeamMember = {
  user_id: string
  name: string | null
}

export type ScheduleJobContext = {
  jobId: string
  jobTitle: string
  project_id: string | null
  teamMembers: ScheduleTeamMember[]
}

function mapJobTitle(
  hcp: string | null | undefined,
  jobName: string | null | undefined,
): string {
  return `${(hcp ?? '').trim() || '—'} · ${(jobName ?? '').trim() || 'Job'}`
}

/** Job + team for Schedule modal navigation (RLS must allow read). */
export async function fetchScheduleJobContext(
  jobId: string,
): Promise<{ data: ScheduleJobContext | null; error: string | null }> {
  try {
    const row = await withSupabaseRetry(
      async () =>
        await supabase
          .from('jobs_ledger')
          .select(
            'id, hcp_number, job_name, project_id, jobs_ledger_team_members(user_id, users(name))',
          )
          .eq('id', jobId)
          .maybeSingle(),
      'fetchScheduleJobContext',
    )
    const r = row as {
      id: string
      hcp_number: string | null
      job_name: string | null
      project_id: string | null
      jobs_ledger_team_members: JobsLedgerTeamMemberEmbed[] | null
    } | null
    if (!r?.id) return { data: null, error: 'Job not found or access denied.' }
    const team = (r.jobs_ledger_team_members ?? []).map((tm) => ({
      user_id: tm.user_id,
      name: tm.users?.name ?? null,
    }))
    const pid =
      r.project_id != null && String(r.project_id).trim() !== ''
        ? String(r.project_id).trim()
        : null
    return {
      data: {
        jobId: r.id,
        jobTitle: mapJobTitle(r.hcp_number, r.job_name),
        project_id: pid,
        teamMembers: team,
      },
      error: null,
    }
  } catch (e) {
    return { data: null, error: formatErrorMessage(e) }
  }
}

const SELECT_FIELDS =
  'id, job_id, bid_id, assignee_user_id, work_date, time_start, time_end, note, shared_block_group_id, created_at, created_by, updated_at, field_moved_at, field_moved_from'

/**
 * Opaque anchor id for a block (v2.1613 bid-anchored blocks): the job uuid for
 * job blocks, `bid:<uuid>` for bid blocks. Lets id-keyed plumbing (maps, drag
 * payloads, placement state) stay single-string; decode with
 * `scheduleBlockAnchorFromId` at the save/title boundaries.
 */
export function scheduleBlockAnchorId(block: Pick<JobScheduleBlockRow, 'job_id' | 'bid_id'>): string {
  return block.job_id ?? `bid:${block.bid_id ?? ''}`
}

export const SCHEDULE_BID_ANCHOR_PREFIX = 'bid:'

export function isScheduleBidAnchorId(anchorId: string): boolean {
  return anchorId.startsWith(SCHEDULE_BID_ANCHOR_PREFIX)
}

/** Split an opaque anchor id back into insert columns. */
export function scheduleBlockAnchorFromId(anchorId: string): { job_id: string | null; bid_id: string | null } {
  return isScheduleBidAnchorId(anchorId)
    ? { job_id: null, bid_id: anchorId.slice(SCHEDULE_BID_ANCHOR_PREFIX.length) }
    : { job_id: anchorId, bid_id: null }
}

const SELECT_FIELDS_WITH_ASSIGNEE_NAME = `${SELECT_FIELDS}, users!job_schedule_blocks_assignee_user_id_fkey(name), creator:users!job_schedule_blocks_created_by_fkey(name)`

export type JobScheduleBlockWithAssigneeName = JobScheduleBlockRow & {
  users: { name: string | null } | null
  /** Joined scheduler name (`created_by` → users); null when unset or the row predates the trigger. */
  creator: { name: string | null } | null
}

/** All schedule blocks for a job (RLS-limited), ordered by day and start time. Capped at 101 rows so callers can detect truncation. */
export async function fetchJobScheduleBlocksForJob(
  jobId: string,
): Promise<{ data: JobScheduleBlockWithAssigneeName[]; error: string | null }> {
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(SELECT_FIELDS_WITH_ASSIGNEE_NAME)
          .eq('job_id', jobId)
          .order('work_date', { ascending: true })
          .order('time_start', { ascending: true })
          .limit(101),
      'fetchJobScheduleBlocksForJob',
    )
    return {
      data: (data ?? []) as JobScheduleBlockWithAssigneeName[],
      error: null,
    }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

/** New UUID for `shared_block_group_id` on insert (browser / modern runtimes). */
export function newJobScheduleSharedBlockGroupId(): string {
  return globalThis.crypto.randomUUID()
}

export async function fetchJobScheduleBlocksForJobDay(
  jobId: string,
  workDate: string,
): Promise<{ data: JobScheduleBlockRow[]; error: string | null }> {
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(SELECT_FIELDS)
          .eq('job_id', jobId)
          .eq('work_date', workDate)
          .order('time_start', { ascending: true }),
      'fetchJobScheduleBlocksForJobDay',
    )
    return { data: (data ?? []) as JobScheduleBlockRow[], error: null }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

/**
 * Every leg of a linked block (same `shared_block_group_id`), one row per
 * assignee. Group-keyed since v2.1613 — group ids are unique UUIDs, so the old
 * job filter was redundant and silently dropped bid-anchored legs.
 */
export async function fetchJobScheduleBlockGroupLegs(
  groupId: string,
): Promise<{ data: JobScheduleBlockRow[]; error: string | null }> {
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(SELECT_FIELDS)
          .eq('shared_block_group_id', groupId),
      'fetchJobScheduleBlockGroupLegs',
    )
    return { data: (data ?? []) as JobScheduleBlockRow[], error: null }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

/** Blocks for many assignees on one day (RLS filters to visible rows). */
export async function fetchScheduleBlocksForAssigneesOnDay(
  assigneeUserIds: string[],
  workDate: string,
): Promise<{ data: JobScheduleBlockRow[]; error: string | null }> {
  if (assigneeUserIds.length === 0) return { data: [], error: null }
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(SELECT_FIELDS)
          .in('assignee_user_id', assigneeUserIds)
          .eq('work_date', workDate)
          .order('time_start', { ascending: true }),
      'fetchScheduleBlocksForAssigneesOnDay',
    )
    return { data: (data ?? []) as JobScheduleBlockRow[], error: null }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

/** Formatted start/end for one `job_schedule_blocks` row (Assign popover). */
export type DispatchScheduledWindowSpan = {
  startLabel: string
  endLabel: string
}

/** One job per `job_id` for Assign popover quick-picks (Dispatch schedule). */
export type DispatchScheduledJobForAssign = {
  jobId: string
  hcp_number: string
  job_name: string
  job_address: string
  service_type_id: string | null
  click_number: string | null
  /** One span per schedule block, same order as Dispatch (start / end display lines). */
  windowSpans: DispatchScheduledWindowSpan[]
  /** Joined time windows for tooltip (e.g. "9:00 AM–12:00 PM; 1:00 PM–4:00 PM"), en-dash between times. */
  windowsLabel: string
  /** Total scheduled minutes for this job across all windows (drives "Apply Schedule %" proportions). */
  scheduledMinutes: number
  /** Earliest window start (minutes past midnight) — schedule-order key for proportional splits. */
  earliestStartMinutes: number
}

const DISPATCH_ASSIGN_SELECT = `${SELECT_FIELDS}, jobs_ledger(hcp_number, job_name, job_address, service_type_id, click_number)`

export type JobScheduleBlockWithJobEmbed = JobScheduleBlockRow & {
  jobs_ledger: {
    hcp_number: string | null
    job_name: string | null
    job_address: string | null
    service_type_id: string | null
    click_number: string | null
  } | null
}

/**
 * Group schedule-block rows (already in `time_start` order) into one assign quick-pick per job.
 * Pure — shared by the per-assignee and batched fetches below.
 */
export function buildDispatchScheduledJobsForAssign(
  rows: JobScheduleBlockWithJobEmbed[],
): DispatchScheduledJobForAssign[] {
  const byJob = new Map<
    string,
    {
      jl: NonNullable<JobScheduleBlockWithJobEmbed['jobs_ledger']>
      windowSpans: DispatchScheduledWindowSpan[]
      scheduledMinutes: number
      earliestStartMinutes: number
    }
  >()
  const enDash = '\u2013'
  for (const r of rows) {
    const jl = r.jobs_ledger
    const rowJobId = r.job_id
    if (!jl || !rowJobId) continue
    const span: DispatchScheduledWindowSpan = {
      startLabel: scheduleFormatTimeHm(r.time_start),
      endLabel: scheduleFormatTimeHm(r.time_end),
    }
    const startMin = pgTimeToMinutes(r.time_start)
    const endMin = pgTimeToMinutes(r.time_end)
    const durMin = Math.max(0, endMin - startMin)
    const existing = byJob.get(rowJobId)
    if (existing) {
      existing.windowSpans.push(span)
      existing.scheduledMinutes += durMin
      existing.earliestStartMinutes = Math.min(
        existing.earliestStartMinutes,
        startMin,
      )
    } else {
      byJob.set(rowJobId, {
        jl,
        windowSpans: [span],
        scheduledMinutes: durMin,
        earliestStartMinutes: startMin,
      })
    }
  }
  const data: DispatchScheduledJobForAssign[] = []
  for (const [
    jobId,
    { jl, windowSpans, scheduledMinutes, earliestStartMinutes },
  ] of byJob) {
    data.push({
      jobId,
      hcp_number: (jl.hcp_number ?? '').trim(),
      job_name: (jl.job_name ?? '').trim() || '—',
      job_address: (jl.job_address ?? '').trim(),
      service_type_id: jl.service_type_id ?? null,
      click_number: jl.click_number ?? null,
      windowSpans,
      windowsLabel: windowSpans
        .map((s) => `${s.startLabel}${enDash}${s.endLabel}`)
        .join('; '),
      scheduledMinutes,
      earliestStartMinutes,
    })
  }
  data.sort((a, b) => {
    const ha = a.hcp_number || ''
    const hb = b.hcp_number || ''
    const c = hb.localeCompare(ha, undefined, { numeric: true })
    if (c !== 0) return c
    return a.job_name.localeCompare(b.job_name, undefined, {
      sensitivity: 'base',
    })
  })
  return data
}

/**
 * Distinct jobs from `job_schedule_blocks` for an assignee on `work_date`, with labels for assign UI.
 * RLS matches other schedule reads.
 */
export async function fetchDispatchScheduledJobsForAssigneeDay(
  assigneeUserId: string,
  workDateYmd: string,
): Promise<{ data: DispatchScheduledJobForAssign[]; error: string | null }> {
  const uid = assigneeUserId.trim()
  const wd = workDateYmd.trim()
  if (!uid || !wd) return { data: [], error: null }
  try {
    const raw = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(DISPATCH_ASSIGN_SELECT)
          .eq('assignee_user_id', uid)
          .eq('work_date', wd)
          .order('time_start', { ascending: true }),
      'fetchDispatchScheduledJobsForAssigneeDay',
    )
    const rows = (raw ?? []) as JobScheduleBlockWithJobEmbed[]
    return { data: buildDispatchScheduledJobsForAssign(rows), error: null }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

/**
 * Batched variant for the People → Hours Align modal: assign quick-picks for many assignees on one
 * `work_date` in a single query, keyed by assignee user id (assignees with no blocks are absent).
 */
export async function fetchDispatchScheduledJobsForAssigneesOnDay(
  assigneeUserIds: string[],
  workDateYmd: string,
): Promise<{
  data: Map<string, DispatchScheduledJobForAssign[]>
  error: string | null
}> {
  const uids = Array.from(
    new Set(assigneeUserIds.map((u) => u.trim()).filter((u) => u.length > 0)),
  )
  const wd = workDateYmd.trim()
  if (uids.length === 0 || !wd) return { data: new Map(), error: null }
  try {
    const raw = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(DISPATCH_ASSIGN_SELECT)
          .in('assignee_user_id', uids)
          .eq('work_date', wd)
          .order('time_start', { ascending: true }),
      'fetchDispatchScheduledJobsForAssigneesOnDay',
    )
    const rows = (raw ?? []) as JobScheduleBlockWithJobEmbed[]
    const byUser = new Map<string, JobScheduleBlockWithJobEmbed[]>()
    for (const r of rows) {
      const list = byUser.get(r.assignee_user_id)
      if (list) list.push(r)
      else byUser.set(r.assignee_user_id, [r])
    }
    const data = new Map<string, DispatchScheduledJobForAssign[]>()
    for (const [uid, userRows] of byUser)
      data.set(uid, buildDispatchScheduledJobsForAssign(userRows))
    return { data, error: null }
  } catch (e) {
    return { data: new Map(), error: formatErrorMessage(e) }
  }
}

/**
 * One assignee's blocks in an inclusive work_date range, thrown as the client throws so a reader
 * keeps the failure's class (#183 PR 3: My Schedule draws a lost signal with Retry and a refusal
 * with its reason, never an empty day). `fetchScheduleBlocksForAssigneeDateRange` is the same read
 * with the error flattened to its sentence.
 */
export async function readScheduleBlocksForAssigneeDateRange(
  assigneeUserId: string,
  fromDate: string,
  toDate: string,
): Promise<JobScheduleBlockRow[]> {
  const data = await withSupabaseRetry(
    async () =>
      await supabase
        .from('job_schedule_blocks')
        .select(SELECT_FIELDS)
        .eq('assignee_user_id', assigneeUserId)
        .gte('work_date', fromDate)
        .lte('work_date', toDate)
        .order('work_date', { ascending: true })
        .order('time_start', { ascending: true }),
    // The name a failure reads with: *Couldn't load schedule: …*, as Job Mode's own read says it.
    'load schedule',
  )
  return (data ?? []) as JobScheduleBlockRow[]
}

export async function fetchScheduleBlocksForAssigneeDateRange(
  assigneeUserId: string,
  fromDate: string,
  toDate: string,
): Promise<{ data: JobScheduleBlockRow[]; error: string | null }> {
  try {
    return { data: await readScheduleBlocksForAssigneeDateRange(assigneeUserId, fromDate, toDate), error: null }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

/** All blocks for one job in an inclusive work_date range (Sunday–Saturday week, etc.). */
export async function fetchJobScheduleBlocksForJobDateRange(
  jobId: string,
  fromDate: string,
  toDate: string,
): Promise<{ data: JobScheduleBlockRow[]; error: string | null }> {
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(SELECT_FIELDS)
          .eq('job_id', jobId)
          .gte('work_date', fromDate)
          .lte('work_date', toDate)
          .order('work_date', { ascending: true })
          .order('time_start', { ascending: true }),
      'fetchJobScheduleBlocksForJobDateRange',
    )
    return { data: (data ?? []) as JobScheduleBlockRow[], error: null }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

/** All schedule blocks visible to the caller in an inclusive work_date range (Schedule dispatch hub). */
export async function fetchJobScheduleBlocksForHubDateRange(
  fromDate: string,
  toDate: string,
): Promise<{ data: JobScheduleBlockRow[]; error: string | null }> {
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(SELECT_FIELDS)
          .gte('work_date', fromDate)
          .lte('work_date', toDate)
          .order('assignee_user_id', { ascending: true })
          .order('work_date', { ascending: true })
          .order('time_start', { ascending: true }),
      'fetchJobScheduleBlocksForHubDateRange',
    )
    return { data: (data ?? []) as JobScheduleBlockRow[], error: null }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

/** All schedule blocks in a shared mirror group (any work_date); hub peer details. */
export async function fetchJobScheduleBlocksForSharedGroupId(
  sharedBlockGroupId: string,
): Promise<{ data: JobScheduleBlockRow[]; error: string | null }> {
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select(SELECT_FIELDS)
          .eq('shared_block_group_id', sharedBlockGroupId)
          .order('work_date', { ascending: true })
          .order('time_start', { ascending: true })
          .order('assignee_user_id', { ascending: true }),
      'fetchJobScheduleBlocksForSharedGroupId',
    )
    return { data: (data ?? []) as JobScheduleBlockRow[], error: null }
  } catch (e) {
    return { data: [], error: formatErrorMessage(e) }
  }
}

export async function insertJobScheduleBlock(
  row: Database['public']['Tables']['job_schedule_blocks']['Insert'],
): Promise<{ data: JobScheduleBlockRow | null; error: string | null }> {
  try {
    const data = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .insert(row)
          .select(SELECT_FIELDS)
          .single(),
      'insertJobScheduleBlock',
    )
    return { data: data as JobScheduleBlockRow | null, error: null }
  } catch (e) {
    return { data: null, error: formatErrorMessage(e) }
  }
}

/**
 * All assignees' blocks in ONE atomic insert (single PostgREST statement —
 * all rows land or none). Replaces the per-assignee await loop in
 * ScheduleJobModal, which could strand a partial schedule when the DB
 * stalled mid-loop (2026-07-28 incident).
 */
export async function insertJobScheduleBlocks(
  rows: Array<Database['public']['Tables']['job_schedule_blocks']['Insert']>,
): Promise<{ error: string | null }> {
  if (rows.length === 0) return { error: null }
  try {
    await withSupabaseRetry(
      async () =>
        await supabase.from('job_schedule_blocks').insert(rows).select('id'),
      'insertJobScheduleBlocks',
    )
    return { error: null }
  } catch (e) {
    return { error: formatErrorMessage(e) }
  }
}

/**
 * A saved move of a block, or of a linked group, tells the people whose own days changed (punch list #494, PR 4). The
 * function reads the move back from the schedule's own ledger, so this hands it the id alone. The tell runs beside
 * the save and never fails it: the promise answers null for a refusal, a failure and a slow answer.
 */
function tellDayMoved(blockOrGroupId: string): Promise<JobTold | null> {
  return tellJobOfChange(supabase, { kind: 'day_moved', id: blockOrGroupId })
}

/** What a write that may move a day answers: `told` is the tell as it runs, only when the write named a day or a person. */
export type ScheduleMoveResult = { error: string | null; told?: Promise<JobTold | null> }

export async function updateJobScheduleBlock(
  id: string,
  patch: Database['public']['Tables']['job_schedule_blocks']['Update'],
): Promise<ScheduleMoveResult> {
  try {
    await withSupabaseRetry(
      async () =>
        await supabase.from('job_schedule_blocks').update(patch).eq('id', id),
      'updateJobScheduleBlock',
    )
    // Only a write that names a day or a person can move one: hours and notes tell nobody.
    if (patch.work_date !== undefined || patch.assignee_user_id !== undefined) return { error: null, told: tellDayMoved(id) }
    return { error: null }
  } catch (e) {
    return { error: formatErrorMessage(e) }
  }
}

/**
 * Atomically moves every leg of a linked group to `newWorkDate` (assignees
 * unchanged); overlap-checked in the RPC. `jobId` may be null for bid-anchored
 * groups (v2.1613) — the RPC matches by group alone when it is.
 */
export async function moveJobScheduleBlockGroupViaRpc(
  jobId: string | null,
  sharedBlockGroupId: string,
  newWorkDate: string,
): Promise<ScheduleMoveResult> {
  try {
    await withSupabaseRetry(
      async () =>
        await supabase.rpc('move_job_schedule_block_group', {
          // Cast: SQL args are inherently nullable and the RPC handles NULL
          // (v2.1613), but gen-types emits non-null `string` for uuid args.
          p_job_id: jobId as string,
          p_shared_block_group_id: sharedBlockGroupId,
          p_new_work_date: newWorkDate,
        }),
      'move linked schedule blocks to new day',
    )
    return { error: null, told: tellDayMoved(sharedBlockGroupId) }
  } catch (e) {
    return { error: formatErrorMessage(e) }
  }
}

/**
 * Sync times/note for every leg of a linked block (same
 * `shared_block_group_id`). Group-keyed since v2.1613 (see
 * fetchJobScheduleBlockGroupLegs) — the old job filter silently no-oped
 * bid-anchored groups.
 */
export async function updateJobScheduleBlockGroup(
  groupId: string,
  patch: Pick<
    Database['public']['Tables']['job_schedule_blocks']['Update'],
    'time_start' | 'time_end' | 'note'
  >,
): Promise<{ error: string | null }> {
  try {
    await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .update(patch)
          .eq('shared_block_group_id', groupId),
      'updateJobScheduleBlockGroup',
    )
    return { error: null }
  } catch (e) {
    return { error: formatErrorMessage(e) }
  }
}

/**
 * Ensure a row has a non-null `shared_block_group_id` (legacy solo rows).
 * Returns existing or newly assigned UUID.
 */
export async function ensureSharedBlockGroupForRow(
  id: string,
): Promise<{ data: string | null; error: string | null }> {
  try {
    const row = await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .select('shared_block_group_id')
          .eq('id', id)
          .maybeSingle(),
      'ensureSharedBlockGroupForRow',
    )
    const cur = row as { shared_block_group_id: string | null } | null
    if (!cur) return { data: null, error: 'Block not found.' }
    if (cur.shared_block_group_id)
      return { data: cur.shared_block_group_id, error: null }
    const gid = newJobScheduleSharedBlockGroupId()
    await withSupabaseRetry(
      async () =>
        await supabase
          .from('job_schedule_blocks')
          .update({ shared_block_group_id: gid })
          .eq('id', id),
      'ensureSharedBlockGroupForRow patch',
    )
    return { data: gid, error: null }
  } catch (e) {
    return { data: null, error: formatErrorMessage(e) }
  }
}

export async function deleteJobScheduleBlock(
  id: string,
): Promise<{ error: string | null }> {
  try {
    await withSupabaseRetry(
      async () =>
        await supabase.from('job_schedule_blocks').delete().eq('id', id),
      'deleteJobScheduleBlock',
    )
    return { error: null }
  } catch (e) {
    return { error: formatErrorMessage(e) }
  }
}
