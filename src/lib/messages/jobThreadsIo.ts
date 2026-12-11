/**
 * Messages → Job threads: the reads behind `jobThreads.ts` (punch list #498, PR 3). Reads only, and each under the
 * reader's own access, so the tab can never show a note the job's window would not.
 *
 * - **My jobs** is the phone's own read (`jobMode/myJobsIo.ts`), asked as an office seat.
 * - **Every job** is the newest notes of the span, whatever their job, cut at `EVERY_NOTES_LIMIT`. The jobs it
 *   names are cut at `EVERY_JOB_LIMIT`, newest note first, before their names and people are asked for.
 * - **By crew** reads who is on each of those jobs: its crew rows, and its schedule blocks in My jobs' own span.
 *
 * A read that fails throws, and the tab draws its failure with Retry.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { myJobsSpan, type MyJobLabel, type MyJobNote } from '../jobMode/myJobs'
import {
  MY_JOBS_IDS_CHUNK,
  MY_JOBS_JOB_SELECT,
  MY_JOBS_NOTE_SELECT,
  chunked,
  defaultMyJobsIo,
  myJobLabelOf,
  myJobNoteOf,
  type MyJobsJobRow,
  type MyJobsNoteRow,
  type MyJobsRead,
} from '../jobMode/myJobsIo'
import { EVERY_JOB_LIMIT, type JobThreadPerson } from './jobThreads'

export type JobThreadsRead = {
  /** The phone's read of the reader's own jobs. */
  mine: MyJobsRead
  /** The notes of the jobs Every job draws. */
  everyNotes: MyJobNote[]
  /** True when the span held more notes than one read asks for, so an older job may be missing. */
  cut: boolean
  /** What each job of either list is called. */
  labels: Record<string, MyJobLabel>
  /** Who is on each job Every job draws. */
  people: Record<string, JobThreadPerson[]>
}

export type JobThreadsIo = {
  load: (ask: { userId: string; todayYmd: string }) => Promise<JobThreadsRead>
  /** My jobs alone, for the count the tab's name wears while another tab is open. */
  loadMine: (ask: { userId: string; todayYmd: string }) => Promise<MyJobsRead>
}

/** The most notes the span's read asks for. */
export const EVERY_NOTES_LIMIT = 1000

type CrewRow = { job_id: string | null; user_id: string | null; users: { name: string | null } | null }
type BlockRow = { job_id: string | null; assignee_user_id: string | null; users: { name: string | null } | null }

/** The jobs the notes name, newest note first, cut at the limit. The notes come newest first. */
export function newestJobIds(notes: readonly MyJobNote[], limit: number = EVERY_JOB_LIMIT): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  for (const n of notes) {
    if (seen.has(n.jobId)) continue
    seen.add(n.jobId)
    ids.push(n.jobId)
    if (ids.length >= limit) break
  }
  return ids
}

/** Who is on each job, each person once a job, a crew row's name kept over a block's missing one. */
export function peopleByJob(rows: ReadonlyArray<{ jobId: string | null; userId: string | null; name: string | null }>): Record<string, JobThreadPerson[]> {
  const out: Record<string, JobThreadPerson[]> = {}
  for (const r of rows) {
    if (!r.jobId || !r.userId) continue
    const list = (out[r.jobId] ??= [])
    const have = list.find((p) => p.userId === r.userId)
    if (!have) list.push({ userId: r.userId, name: r.name })
    else if (!have.name && r.name) have.name = r.name
  }
  return out
}

export const defaultJobThreadsIo: JobThreadsIo = {
  loadMine: ({ userId, todayYmd }) => defaultMyJobsIo.load({ userId, fieldSeat: false, todayYmd }),

  load: async ({ userId, todayYmd }) => {
    const span = myJobsSpan(todayYmd)
    // The day before, as an instant: a note of the span's first evening is never cut off by the zone.
    const notesSince = `${span.notesFrom}T00:00:00.000Z`

    const [mine, everyRaw] = await Promise.all([
      defaultMyJobsIo.load({ userId, fieldSeat: false, todayYmd }),
      withSupabaseRetry(
        async () =>
          supabase.from('jobs_ledger_thread_notes').select(MY_JOBS_NOTE_SELECT).gte('created_at', notesSince).order('created_at', { ascending: false }).limit(EVERY_NOTES_LIMIT),
        'load the jobs’ notes',
      ),
    ])

    const everyRows = (everyRaw ?? []) as unknown as MyJobsNoteRow[]
    const allNotes = everyRows.map(myJobNoteOf).filter((n): n is MyJobNote => n !== null)
    const everyIds = newestJobIds(allNotes)
    const drawn = new Set(everyIds)
    const everyNotes = allNotes.filter((n) => drawn.has(n.jobId))

    const labels: Record<string, MyJobLabel> = { ...mine.labels }
    const unnamed = everyIds.filter((id) => !labels[id])
    const idChunks = chunked(everyIds, MY_JOBS_IDS_CHUNK)

    const [jobParts, crewParts, blockParts] = await Promise.all([
      Promise.all(chunked(unnamed, MY_JOBS_IDS_CHUNK).map((ids) => withSupabaseRetry(async () => supabase.from('jobs_ledger').select(MY_JOBS_JOB_SELECT).in('id', ids), 'load the jobs'))),
      Promise.all(idChunks.map((ids) => withSupabaseRetry(async () => supabase.from('jobs_ledger_team_members').select('job_id, user_id, users(name)').in('job_id', ids), 'load the crews'))),
      Promise.all(
        idChunks.map((ids) =>
          withSupabaseRetry(
            async () =>
              supabase
                .from('job_schedule_blocks')
                .select('job_id, assignee_user_id, users!job_schedule_blocks_assignee_user_id_fkey(name)')
                .in('job_id', ids)
                .gte('work_date', span.blocksFrom)
                .lte('work_date', span.blocksTo),
            'load the schedule',
          ),
        ),
      ),
    ])

    for (const row of jobParts.flatMap((p) => (p ?? []) as MyJobsJobRow[])) labels[row.id] = myJobLabelOf(row)

    const crew = crewParts.flatMap((p) => (p ?? []) as unknown as CrewRow[]).map((r) => ({ jobId: r.job_id, userId: r.user_id, name: r.users?.name ?? null }))
    const blocks = blockParts.flatMap((p) => (p ?? []) as unknown as BlockRow[]).map((r) => ({ jobId: r.job_id, userId: r.assignee_user_id, name: r.users?.name ?? null }))

    return { mine, everyNotes, cut: everyRows.length >= EVERY_NOTES_LIMIT, labels, people: peopleByJob([...crew, ...blocks]) }
  },
}
