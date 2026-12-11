/**
 * The office's list of job threads (punch list #498, PR 3): the phone's **My jobs** rows (`jobMode/myJobs.ts`),
 * sorted three ways, with a job a person can make **quiet**.
 *
 * - **My jobs**: the jobs the reader is on.
 * - **By crew**: the same job threads under each job's lead. The app has no named crews, so a crew is the jobs one
 *   person leads. A job with no lead sits under *No lead*, last.
 * - **Every job**: every job with a note in the span, newest note first, at most `EVERY_JOB_LIMIT`.
 * - **Quiet**: a quiet job counts nothing new and is drawn after the others. It is kept per person on the device,
 *   beside the looks, so it owes no migration (the build's call 498-E).
 *
 * It changes nothing about who may read a note: the rows are built from notes the reader's own access returned.
 * Pure: the notes, the jobs, the looks, the quiet set and today's day are handed in. No screen draws it yet.
 */
import { buildMyJobs, type MyJobLabel, type MyJobNote, type MyJobRow } from '../jobMode/myJobs'
import type { UpdatesViewer } from '../phoneLayout/jobUpdatesNewest'

export type TeamSort = 'mine' | 'crew' | 'every'

/** The three sorts, in the order they are drawn, with the exact name of each. */
export const TEAM_SORTS: ReadonlyArray<{ key: TeamSort; label: string }> = [
  { key: 'mine', label: 'My jobs' },
  { key: 'crew', label: 'By crew' },
  { key: 'every', label: 'Every job' },
]

/** The sort a word names, My jobs for a word that names none. */
export function teamSortOf(raw: string | null | undefined): TeamSort {
  const word = (raw ?? '').trim()
  return word === 'crew' || word === 'every' ? word : 'mine'
}

/** The most rows Every job draws. */
export const EVERY_JOB_LIMIT = 100
/** The heading of the jobs nobody leads. */
export const NO_LEAD_TITLE = 'No lead'

/** A job as the list needs it: what it is called, and who leads it. */
export type TeamThreadJob = MyJobLabel & { leadUserId: string | null; leadName: string | null }

export type TeamThreadRow = MyJobRow & { quiet: boolean }

export type TeamThreadsInput = {
  notes: readonly MyJobNote[]
  jobs: Readonly<Record<string, TeamThreadJob | undefined>>
  /** The jobs the reader is on: their crew rows and their schedule blocks. */
  myJobIds: readonly string[]
  viewer: UpdatesViewer
  looks: Readonly<Record<string, string | null | undefined>>
  quiet: ReadonlySet<string>
  todayYmd: string
}

/** Rows in their drawn order, the quiet ones last and counting nothing. The order within each half is kept. */
function withQuiet(rows: readonly MyJobRow[], quiet: ReadonlySet<string>): TeamThreadRow[] {
  const loud: TeamThreadRow[] = []
  const hushed: TeamThreadRow[] = []
  for (const row of rows) {
    if (quiet.has(row.jobId)) hushed.push({ ...row, newCount: 0, quiet: true })
    else loud.push({ ...row, quiet: false })
  }
  // A job that lost its count to quiet no longer belongs ahead of the jobs with something new.
  return [...loud, ...hushed]
}

/** **My jobs**: every job the reader is on, with a note or without. */
export function myTeamThreads(input: TeamThreadsInput): TeamThreadRow[] {
  const mine = new Set(input.myJobIds)
  const rows = buildMyJobs({
    notes: input.notes.filter((n) => mine.has(n.jobId)),
    blockJobIds: input.myJobIds,
    labels: input.jobs,
    viewer: input.viewer,
    looks: input.looks,
    todayYmd: input.todayYmd,
  })
  return withQuiet(rows, input.quiet)
}

/** **Every job**: every job with a note, newest note first, cut at the limit. Quiet jobs are after the cut's rows. */
export function everyTeamThreads(input: TeamThreadsInput, limit: number = EVERY_JOB_LIMIT): TeamThreadRow[] {
  const rows = buildMyJobs({ notes: input.notes, blockJobIds: [], labels: input.jobs, viewer: input.viewer, looks: input.looks, todayYmd: input.todayYmd })
  const newestFirst = [...rows].sort((a, b) => Date.parse(b.newestAt ?? '') - Date.parse(a.newestAt ?? '') || a.title.localeCompare(b.title))
  return withQuiet(newestFirst.slice(0, Math.max(0, limit)), input.quiet)
}

export type TeamCrew = {
  /** The lead's account, or empty for the jobs nobody leads. */
  key: string
  /** The lead's name, or *No lead*. */
  title: string
  rows: TeamThreadRow[]
  /** The notes new to the reader across the crew's jobs. */
  newCount: number
}

/** **By crew**: rows under each job's lead, the leads by name, the jobs nobody leads last. Rows keep their order. */
export function groupByCrew(rows: readonly TeamThreadRow[], jobs: Readonly<Record<string, TeamThreadJob | undefined>>): TeamCrew[] {
  const crews = new Map<string, TeamCrew>()
  for (const row of rows) {
    const job = jobs[row.jobId]
    const key = (job?.leadUserId ?? '').trim()
    const title = key ? (job?.leadName ?? '').trim() || NO_LEAD_TITLE : NO_LEAD_TITLE
    // A lead whose name the reader cannot be shown still has a crew of their own, keyed by account.
    const crew = crews.get(key) ?? { key, title, rows: [], newCount: 0 }
    crew.rows.push(row)
    crew.newCount += row.newCount
    crews.set(key, crew)
  }
  return [...crews.values()].sort((a, b) => {
    if (!a.key !== !b.key) return a.key ? -1 : 1
    return a.title.localeCompare(b.title) || a.key.localeCompare(b.key)
  })
}

/** The rows whose number, name or address holds every word of the search. All of them for an empty search. */
export function searchTeamThreads<R extends Pick<MyJobRow, 'title' | 'where'>>(rows: readonly R[], query: string): R[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...rows]
  return rows.filter((row) => {
    const hay = `${row.title} ${row.where}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** The notes new to the reader across the rows. A quiet job adds none. */
export function teamNewCount(rows: readonly TeamThreadRow[]): number {
  return rows.reduce((n, r) => n + r.newCount, 0)
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

/** Where a person's quiet jobs are kept on the device. */
export function teamQuietKey(userId: string): string {
  return `pt_team_quiet_${userId}`
}

/** The person's quiet jobs. None when nothing is kept, or storage cannot be read, or what is kept is not a list. */
export function readTeamQuiet(storage: StorageLike | null | undefined, userId: string | null | undefined): Set<string> {
  if (!userId) return new Set()
  try {
    const kept: unknown = JSON.parse(storage?.getItem(teamQuietKey(userId)) ?? '[]')
    return new Set(Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string' && id !== '') : [])
  } catch {
    return new Set()
  }
}

/** The set with one job made quiet, or made loud again. A new set: the one handed in is not changed. */
export function toggleTeamQuiet(quiet: ReadonlySet<string>, jobId: string): Set<string> {
  const next = new Set(quiet)
  if (next.has(jobId)) next.delete(jobId)
  else if (jobId) next.add(jobId)
  return next
}

/** Keep the quiet jobs. A phone with storage switched off keeps none. */
export function writeTeamQuiet(storage: StorageLike | null | undefined, userId: string | null | undefined, quiet: ReadonlySet<string>): void {
  if (!userId) return
  try {
    storage?.setItem(teamQuietKey(userId), JSON.stringify([...quiet].sort()))
  } catch {
    // Nothing is kept: the job is quiet until the page is left.
  }
}

/** The press on a row: what it says for a loud job and for a quiet one. */
export function quietPressLabel(quiet: boolean): string {
  return quiet ? 'Count this job again' : 'Make this job quiet'
}
