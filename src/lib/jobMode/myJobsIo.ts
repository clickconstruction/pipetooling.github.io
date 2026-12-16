/**
 * My jobs on the phone's Inbox: the reads behind `myJobs.ts` (punch list #498, PR 2). Reads only, and each under the
 * reader's own access, so the list can never show a note the job's window would not.
 *
 * - **A helper or a sub** is asked for no list of jobs: the database already answers only the notes of the jobs
 *   they are on (`helper_on_job` and the branch's own dispatch check), and a helper cannot read their own crew row.
 * - **Any other seat** reads every job's notes, so the notes are asked for by job: the reader's own crew rows and
 *   their own schedule blocks in the span.
 *
 * A read that fails throws, and the section draws its failure with Retry.
 *
 * A note's writer is named by the read itself when the reader can see that person's row. A helper or a sub sees few
 * rows of `users`, so the writers left bare are asked of the names function, which answers a name alone to anyone
 * signed in (finding 1103). That second read fails quiet: the line then opens on its day, as it did.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { fetchUserDisplayNames } from '../userDisplayNames'
import { myJobsSpan, unnamedWriterIds, withWriterNames, type MyJobLabel, type MyJobNote } from './myJobs'

export type MyJobsRead = {
  notes: MyJobNote[]
  blockJobIds: string[]
  labels: Record<string, MyJobLabel>
}

export type MyJobsIo = {
  load: (ask: { userId: string; fieldSeat: boolean; todayYmd: string }) => Promise<MyJobsRead>
}

/** The most notes one read asks for. Two weeks of a crew's jobs sit well under it. */
export const MY_JOBS_NOTES_LIMIT = 400
/** The most job ids one read names, so the address of the read stays short. */
export const MY_JOBS_IDS_CHUNK = 100

/** What a note's read asks for. Messages → Job threads asks the same (`messages/jobThreadsIo.ts`). */
export const MY_JOBS_NOTE_SELECT = 'id, job_id, body, created_at, author_user_id, author:users!jobs_ledger_thread_notes_author_user_id_fkey(name)'
const NOTE_SELECT = MY_JOBS_NOTE_SELECT

export type MyJobsNoteRow = { job_id: string | null; body: string | null; created_at: string; author_user_id: string | null; author: { name: string | null } | null }
export type MyJobsJobRow = { id: string; hcp_number: string | null; click_number: string | null; job_name: string | null; job_address: string | null }

/** What a job is called, from its row: its number (the HCP one first), its name and where it is. */
export const myJobLabelOf = (row: MyJobsJobRow): MyJobLabel => ({
  number: (row.hcp_number ?? '').trim() || (row.click_number ?? '').trim() || null,
  name: row.job_name ?? null,
  address: row.job_address ?? null,
})

/** The columns a job's label is read from. */
export const MY_JOBS_JOB_SELECT = 'id, hcp_number, click_number, job_name, job_address'

export function chunked<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export const myJobNoteOf = (r: MyJobsNoteRow): MyJobNote | null =>
  r.job_id ? { jobId: r.job_id, createdAt: r.created_at, body: r.body ?? '', authorUserId: r.author_user_id ?? null, authorName: r.author?.name ?? null } : null

/**
 * The notes with every writer named that can be: the ones the read left bare are asked of the names function, once.
 * No bare writer, no second read. The asker is handed in so a test can stand in for it; it answers none when it fails.
 */
export async function nameBareWriters(
  notes: readonly MyJobNote[],
  ask: (ids: string[]) => Promise<ReadonlyArray<{ id: string; name: string | null }>> = fetchUserDisplayNames,
): Promise<MyJobNote[]> {
  const bare = unnamedWriterIds(notes)
  if (bare.length === 0) return [...notes]
  const named = await ask(bare).catch(() => [])
  return withWriterNames(notes, named)
}

export const defaultMyJobsIo: MyJobsIo = {
  load: async ({ userId, fieldSeat, todayYmd }) => {
    const span = myJobsSpan(todayYmd)
    // The day before, as an instant: a note of the span's first evening is never cut off by the zone.
    const notesSince = `${span.notesFrom}T00:00:00.000Z`

    const [blocksRaw, crewRaw] = await Promise.all([
      withSupabaseRetry(
        async () =>
          supabase
            .from('job_schedule_blocks')
            .select('job_id')
            .eq('assignee_user_id', userId)
            .gte('work_date', span.blocksFrom)
            .lte('work_date', span.blocksTo)
            .not('job_id', 'is', null),
        'load your schedule',
      ),
      fieldSeat
        ? Promise.resolve([])
        : withSupabaseRetry(async () => supabase.from('jobs_ledger_team_members').select('job_id').eq('user_id', userId), 'load your crews'),
    ])

    const blockJobIds = [...new Set(((blocksRaw ?? []) as Array<{ job_id: string | null }>).map((r) => r.job_id).filter((id): id is string => !!id))]
    const crewJobIds = [...new Set(((crewRaw ?? []) as Array<{ job_id: string | null }>).map((r) => r.job_id).filter((id): id is string => !!id))]

    let noteRows: MyJobsNoteRow[] = []
    if (fieldSeat) {
      const rows = await withSupabaseRetry(
        async () =>
          supabase.from('jobs_ledger_thread_notes').select(NOTE_SELECT).gte('created_at', notesSince).order('created_at', { ascending: false }).limit(MY_JOBS_NOTES_LIMIT),
        'load your jobs’ notes',
      )
      noteRows = (rows ?? []) as unknown as MyJobsNoteRow[]
    } else {
      const mine = [...new Set([...blockJobIds, ...crewJobIds])]
      const parts = await Promise.all(
        chunked(mine, MY_JOBS_IDS_CHUNK).map((ids) =>
          withSupabaseRetry(
            async () =>
              supabase
                .from('jobs_ledger_thread_notes')
                .select(NOTE_SELECT)
                .in('job_id', ids)
                .gte('created_at', notesSince)
                .order('created_at', { ascending: false })
                .limit(MY_JOBS_NOTES_LIMIT),
            'load your jobs’ notes',
          ),
        ),
      )
      noteRows = parts.flatMap((p) => (p ?? []) as unknown as MyJobsNoteRow[])
    }

    const read = noteRows.map(myJobNoteOf).filter((n): n is MyJobNote => n !== null)
    const notes = await nameBareWriters(read)
    const listed = [...new Set([...blockJobIds, ...notes.map((n) => n.jobId)])]

    const labels: Record<string, MyJobLabel> = {}
    const jobParts = await Promise.all(
      chunked(listed, MY_JOBS_IDS_CHUNK).map((ids) =>
        withSupabaseRetry(async () => supabase.from('jobs_ledger').select(MY_JOBS_JOB_SELECT).in('id', ids), 'load your jobs'),
      ),
    )
    for (const row of jobParts.flatMap((p) => (p ?? []) as MyJobsJobRow[])) {
      labels[row.id] = myJobLabelOf(row)
    }

    return { notes, blockJobIds, labels }
  },
}
