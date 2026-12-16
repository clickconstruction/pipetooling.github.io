/**
 * Messages → **Job threads** (punch list #498, PR 3): the office's list of job threads. A job's notes are its
 * thread, and this is the phone's **My jobs** rows (`jobMode/myJobs.ts`) sorted three ways, with a job a person can
 * make **quiet**.
 *
 * - **My jobs**: the phone's own list and rule, drawn for the office seat (the build's call 498-H).
 * - **By crew**: every job's thread under each person on the job. The app has no named crews, and on prod nearly
 *   every job names the same master account, so a crew is read from who is on the job: its crew rows and its
 *   schedule blocks. A job with three people is under each of the three. A job with nobody on it is under
 *   *Nobody on it yet*, last (498-F).
 * - **Every job**: every job with a note in the span, newest note first, at most `EVERY_JOB_LIMIT` (498-G).
 * - **Quiet**: a quiet job counts nothing new and is drawn after the others. It is kept per person on the device,
 *   beside the looks, so it owes no migration (498-E).
 *
 * It changes nothing about who may read a note: the rows are built from notes the reader's own access returned.
 * Pure: the notes, the jobs, the people, the looks, the quiet set and today's day are handed in.
 */
import { buildMyJobs, jobsWithNew, type MyJobLabel, type MyJobNote, type MyJobRow } from '../jobMode/myJobs'
import type { UpdatesViewer } from '../phoneLayout/jobUpdatesNewest'
import { VIEW_PARAM } from '../myMail/tab'

export type JobThreadsSort = 'mine' | 'crew' | 'every'

/** The three sorts, in the order they are drawn, with the exact name of each. */
export const JOB_THREADS_SORTS: ReadonlyArray<{ key: JobThreadsSort; label: string }> = [
  { key: 'mine', label: 'My jobs' },
  { key: 'crew', label: 'By crew' },
  { key: 'every', label: 'Every job' },
]

const PARAM_OF_SORT: Readonly<Record<JobThreadsSort, string>> = { mine: 'mine', crew: 'by-crew', every: 'every-job' }

/** The sort a URL asks for in `?view=`, My jobs when it asks for none or for one there is no sort for. */
export function jobThreadsSortOf(search: URLSearchParams): JobThreadsSort {
  const word = search.get(VIEW_PARAM)?.trim() ?? ''
  return word === PARAM_OF_SORT.crew ? 'crew' : word === PARAM_OF_SORT.every ? 'every' : 'mine'
}

/** The search with a sort picked, every other param kept. My jobs takes the param away. */
export function withJobThreadsSort(search: URLSearchParams, sort: JobThreadsSort): URLSearchParams {
  const next = new URLSearchParams(search)
  if (sort === 'mine') next.delete(VIEW_PARAM)
  else next.set(VIEW_PARAM, PARAM_OF_SORT[sort])
  return next
}

/** The most rows Every job draws. */
export const EVERY_JOB_LIMIT = 100
/** The heading of the jobs nobody is on. */
export const NOBODY_TITLE = 'Nobody on it yet'
/** The heading of a person whose name the reader cannot be shown. */
export const UNNAMED_PERSON = 'A teammate'

/** One person on a job: a crew row, or a schedule block in the span. */
export type JobThreadPerson = { userId: string; name: string | null }

export type JobThreadRow = MyJobRow & { quiet: boolean }

type Shared = {
  viewer: UpdatesViewer
  looks: Readonly<Record<string, string | null | undefined>>
  quiet: ReadonlySet<string>
  todayYmd: string
}

/** Rows in their drawn order, the quiet ones last and counting nothing. The order within each half is kept. */
function withQuiet(rows: readonly MyJobRow[], quiet: ReadonlySet<string>): JobThreadRow[] {
  const loud: JobThreadRow[] = []
  const hushed: JobThreadRow[] = []
  for (const row of rows) {
    if (quiet.has(row.jobId)) hushed.push({ ...row, newCount: 0, quiet: true })
    else loud.push({ ...row, quiet: false })
  }
  // A job that lost its count to quiet no longer belongs ahead of the jobs with something new.
  return [...loud, ...hushed]
}

export type MyJobThreadsInput = Shared & {
  /** The phone's own read (`myJobsIo.ts`): the notes of the reader's jobs, and the jobs they have a block on. */
  notes: readonly MyJobNote[]
  blockJobIds: readonly string[]
  labels: Readonly<Record<string, MyJobLabel | undefined>>
}

/** **My jobs**: the phone's list, with the quiet jobs last. */
export function myJobThreads(input: MyJobThreadsInput): JobThreadRow[] {
  const rows = buildMyJobs({ notes: input.notes, blockJobIds: input.blockJobIds, labels: input.labels, viewer: input.viewer, looks: input.looks, todayYmd: input.todayYmd })
  return withQuiet(rows, input.quiet)
}

export type EveryJobThreadsInput = Shared & {
  /** Every note the reader's access returned in the span. */
  notes: readonly MyJobNote[]
  labels: Readonly<Record<string, MyJobLabel | undefined>>
}

/** **Every job**: every job with a note, newest note first, cut at the limit. The quiet jobs of the cut are last. */
export function everyJobThreads(input: EveryJobThreadsInput, limit: number = EVERY_JOB_LIMIT): JobThreadRow[] {
  const rows = buildMyJobs({ notes: input.notes, blockJobIds: [], labels: input.labels, viewer: input.viewer, looks: input.looks, todayYmd: input.todayYmd })
  const newestFirst = [...rows].sort((a, b) => Date.parse(b.newestAt ?? '') - Date.parse(a.newestAt ?? '') || a.title.localeCompare(b.title))
  return withQuiet(newestFirst.slice(0, Math.max(0, limit)), input.quiet)
}

export type JobThreadsCrew = {
  /** The person's account, or empty for the jobs nobody is on. */
  key: string
  /** The person's name, *A teammate* for a name the reader cannot be shown, or *Nobody on it yet*. */
  title: string
  rows: JobThreadRow[]
  /** The notes new to the reader across the person's jobs. */
  newCount: number
}

/**
 * **By crew**: the rows under each person on the job, the people by name, the jobs nobody is on last. A job with
 * three people is under each of the three. Rows keep their order.
 */
export function groupByCrew(rows: readonly JobThreadRow[], people: Readonly<Record<string, readonly JobThreadPerson[] | undefined>>): JobThreadsCrew[] {
  const crews = new Map<string, JobThreadsCrew>()
  const put = (key: string, title: string, row: JobThreadRow) => {
    const crew = crews.get(key) ?? { key, title, rows: [], newCount: 0 }
    // A later row may carry the name an earlier one could not.
    if (crew.title === UNNAMED_PERSON && title !== UNNAMED_PERSON) crew.title = title
    crew.rows.push(row)
    crew.newCount += row.newCount
    crews.set(key, crew)
  }
  for (const row of rows) {
    const seen = new Set<string>()
    for (const person of people[row.jobId] ?? []) {
      const key = person.userId.trim()
      if (!key || seen.has(key)) continue
      seen.add(key)
      put(key, (person.name ?? '').trim() || UNNAMED_PERSON, row)
    }
    if (seen.size === 0) put('', NOBODY_TITLE, row)
  }
  return [...crews.values()].sort((a, b) => {
    if (!a.key !== !b.key) return a.key ? -1 : 1
    return a.title.localeCompare(b.title) || a.key.localeCompare(b.key)
  })
}

/** The rows whose number, name or address holds every word of the search. All of them for an empty search. */
export function searchJobThreads<R extends Pick<MyJobRow, 'title' | 'where'>>(rows: readonly R[], query: string): R[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...rows]
  return rows.filter((row) => {
    const hay = `${row.title} ${row.where}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** The count the tab's name wears: the jobs of My jobs with something new. A quiet job adds none. */
export function jobThreadsTabCount(mine: readonly JobThreadRow[]): number {
  return jobsWithNew(mine)
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

/** Where a person's quiet jobs are kept on the device. */
export function jobThreadsQuietKey(userId: string): string {
  return `pt_job_threads_quiet_${userId}`
}

/** The person's quiet jobs. None when nothing is kept, or storage cannot be read, or what is kept is not a list. */
export function readJobThreadsQuiet(storage: StorageLike | null | undefined, userId: string | null | undefined): Set<string> {
  if (!userId) return new Set()
  try {
    const kept: unknown = JSON.parse(storage?.getItem(jobThreadsQuietKey(userId)) ?? '[]')
    return new Set(Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string' && id !== '') : [])
  } catch {
    return new Set()
  }
}

/** The set with one job made quiet, or made loud again. A new set: the one handed in is not changed. */
export function toggleJobThreadsQuiet(quiet: ReadonlySet<string>, jobId: string): Set<string> {
  const next = new Set(quiet)
  if (next.has(jobId)) next.delete(jobId)
  else if (jobId) next.add(jobId)
  return next
}

/** Keep the quiet jobs. A device with storage switched off keeps none. */
export function writeJobThreadsQuiet(storage: StorageLike | null | undefined, userId: string | null | undefined, quiet: ReadonlySet<string>): void {
  if (!userId) return
  try {
    storage?.setItem(jobThreadsQuietKey(userId), JSON.stringify([...quiet].sort()))
  } catch {
    // Nothing is kept: the job is quiet until the page is left.
  }
}

/** The press beside a row: what it does for a loud job and for a quiet one. */
export function quietPressLabel(quiet: boolean): string {
  return quiet ? 'Count again' : 'Make quiet'
}

/** What a screen reader says for the press, with the job it acts on. */
export function quietPressSaid(row: Pick<JobThreadRow, 'title' | 'quiet'>): string {
  return row.quiet ? `Count ${row.title} again` : `Make ${row.title} quiet`
}

/** *3 jobs*, *1 job*: the count a crew's heading wears. */
export function crewJobsWords(count: number): string {
  return `${count} ${count === 1 ? 'job' : 'jobs'}`
}

export const JOB_THREADS_COPY = {
  /** The tab's name, the exact words of the bar. */
  tab: 'Job threads',
  sorts: 'Sort the job threads',
  /** One line under the sorts, so a first-timer knows what each list is. */
  lead: {
    mine: 'Every job you are on, with its newest note.',
    crew: 'Every job with a note in the last two weeks, under each person on it.',
    every: 'Every job with a note in the last two weeks, newest first.',
  } satisfies Record<JobThreadsSort, string>,
  quietChip: 'Quiet',
  /** Under a list that holds a quiet job, so the press is never a mystery. */
  quietNote: 'A quiet job counts nothing new for you on this device. Its notes are still here.',
  search: 'Search by number, name or address',
  searchNone: 'Nothing matches those words. Try the job’s number.',
  loading: 'Loading…',
  loadFailed: "Couldn't load the job threads",
  /** Every job is cut at the limit, and says so. The search reads only the rows drawn. */
  cut: 'Only the jobs with the newest notes are here. Find an older job on Jobs.',
  empty: {
    mine: { main: 'You are on no job right now.', tail: 'A job lists here once you are scheduled on it. Every job has the rest.' },
    crew: { main: 'Nothing waiting on a job’s notes.', tail: 'A job lists here once someone writes a note on it.' },
    every: { main: 'Nothing waiting on a job’s notes.', tail: 'A job lists here once someone writes a note on it.' },
  } satisfies Record<JobThreadsSort, { main: string; tail: string }>,
} as const
