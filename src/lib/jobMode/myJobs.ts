/**
 * **My jobs** on the phone's Inbox (punch list #498, PR 2): every job the person is on, with what is new on its
 * notes since they last looked.
 *
 * A job's notes are the team's thread, and a crew already reads its own job's. What was missing is one place that
 * lists every job a person is on. This is that list, and it changes nothing about who may read a note: the rows are
 * built from notes the reader's own access already returned.
 *
 * - **A job is listed** when the person has a schedule block on it in the span (`myJobsSpan`), or when a note they
 *   can read was written on it in the last two weeks.
 * - **New** is the Job Mode card's own rule (`jobUpdatesNewest.ts`): another person's note, newer than the last
 *   look. With no look kept yet, only a note written today. The look is the one the card's Job updates row keeps,
 *   so the Inbox and the card agree.
 * - **The order** is the jobs with something new first, then the newest note first, then the jobs with no note by
 *   their name.
 *
 * Pure: the notes, the blocks, the looks and today's day are handed in.
 */
import { calendarYmdInAppTzFromIso, ymdAddDays } from '../../utils/dateUtils'
import { newestNoteLine, noteIsViewers, type NewestNote, type UpdatesViewer } from '../phoneLayout/jobUpdatesNewest'

/** One note as the read returns it. */
export type MyJobNote = {
  jobId: string
  createdAt: string
  body: string
  authorUserId: string | null
  authorName: string | null
}

/**
 * The writers whose names the read came back without, each once. A helper or a sub cannot read another person's row in
 * `users`, so the note's own read names only the reader and the few people they can see (finding 1103).
 */
export function unnamedWriterIds(notes: readonly MyJobNote[]): string[] {
  const ids = new Set<string>()
  for (const n of notes) if (n.authorUserId && !n.authorName?.trim()) ids.add(n.authorUserId)
  return [...ids]
}

/**
 * The notes with a name on each one the read left bare, from the names function's rows. A name the read gave stays.
 * A writer the function does not name, or names with nothing, stays bare, and the line then opens on its day.
 */
export function withWriterNames(notes: readonly MyJobNote[], named: ReadonlyArray<{ id: string; name: string | null }>): MyJobNote[] {
  const byId = new Map<string, string>()
  for (const r of named) {
    const name = (r.name ?? '').trim()
    if (r.id && name) byId.set(r.id, name)
  }
  if (byId.size === 0) return [...notes]
  return notes.map((n) => (n.authorUserId && !n.authorName?.trim() && byId.has(n.authorUserId) ? { ...n, authorName: byId.get(n.authorUserId)! } : n))
}

/** What a job is called: its number, its name and where it is. Any may be missing for a job the reader cannot be shown. */
export type MyJobLabel = { number: string | null; name: string | null; address: string | null }

export type MyJobRow = {
  jobId: string
  /** *JP1139 · Riders Walk*, the number or the name alone, or *A job* when neither can be shown. */
  title: string
  /** The job's address, or empty. */
  where: string
  /** *Robert, Thu: Is 25% right?*, or the words for a job with no note. */
  line: string
  /** Other people's notes the reader has not looked at. */
  newCount: number
  /** When the newest note was written, or null for a job with none. */
  newestAt: string | null
}

/** How far back a note lists its job, in days. */
export const MY_JOBS_NOTE_DAYS = 14
/** How far ahead a schedule block lists its job, in days. */
export const MY_JOBS_BLOCK_DAYS_AHEAD = 14
/** The line of a job nobody has written on. */
export const MY_JOBS_NO_NOTE_LINE = 'Nothing written on this job yet.'
/** The title of a job whose number and name the reader cannot be shown. */
export const MY_JOBS_UNNAMED = 'A job'

function mondayOf(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return ymd
  const weekday = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()
  return ymdAddDays(ymd, -((weekday + 6) % 7))
}

/**
 * The days the reads ask for: blocks from last week's Monday through two weeks ahead, and notes written since two
 * weeks ago. Last week's Monday is where the database's own crew rule starts (`helper_on_job`).
 */
export function myJobsSpan(todayYmd: string): { blocksFrom: string; blocksTo: string; notesFrom: string } {
  return {
    blocksFrom: ymdAddDays(mondayOf(todayYmd), -7),
    blocksTo: ymdAddDays(todayYmd, MY_JOBS_BLOCK_DAYS_AHEAD),
    notesFrom: ymdAddDays(todayYmd, -MY_JOBS_NOTE_DAYS),
  }
}

/** *JP1139 · Riders Walk*: the app's own way to name a job. */
export function myJobTitle(label: MyJobLabel | null | undefined): string {
  const number = (label?.number ?? '').trim()
  const name = (label?.name ?? '').trim()
  if (number && name) return `${number} · ${name}`
  return number || name || MY_JOBS_UNNAMED
}

const asNewest = (n: MyJobNote): NewestNote => ({ authorName: n.authorName, authorUserId: n.authorUserId, createdAt: n.createdAt, body: n.body })

/** Whether one note is new to the reader: another person's, and newer than the look. With no look, only one of today. */
export function noteIsNewToViewer(note: MyJobNote, viewer: UpdatesViewer, lastLookIso: string | null, todayYmd: string): boolean {
  if (noteIsViewers(asNewest(note), viewer)) return false
  const written = Date.parse(note.createdAt)
  if (Number.isNaN(written)) return false
  const looked = lastLookIso ? Date.parse(lastLookIso) : Number.NaN
  if (!Number.isNaN(looked)) return written > looked
  return calendarYmdInAppTzFromIso(note.createdAt) === todayYmd
}

export type MyJobsInput = {
  /** Every note the read returned, in any order. */
  notes: readonly MyJobNote[]
  /** The jobs the person has a schedule block on in the span. */
  blockJobIds: readonly string[]
  /** What each job is called, by its id. */
  labels: Readonly<Record<string, MyJobLabel | undefined>>
  viewer: UpdatesViewer
  /** The reader's last look at each job, by its id. */
  looks: Readonly<Record<string, string | null | undefined>>
  todayYmd: string
}

/** The rows of My jobs, in the order they are drawn. */
export function buildMyJobs(input: MyJobsInput): MyJobRow[] {
  const { notes, blockJobIds, labels, viewer, looks, todayYmd } = input
  const byJob = new Map<string, MyJobNote[]>()
  for (const id of blockJobIds) if (id && !byJob.has(id)) byJob.set(id, [])
  for (const note of notes) {
    if (!note.jobId || Number.isNaN(Date.parse(note.createdAt))) continue
    const list = byJob.get(note.jobId)
    if (list) list.push(note)
    else byJob.set(note.jobId, [note])
  }

  const rows: MyJobRow[] = []
  for (const [jobId, list] of byJob) {
    let newest: MyJobNote | null = null
    let newCount = 0
    const look = looks[jobId] ?? null
    for (const note of list) {
      if (!newest || Date.parse(note.createdAt) >= Date.parse(newest.createdAt)) newest = note
      if (noteIsNewToViewer(note, viewer, look, todayYmd)) newCount += 1
    }
    const label = labels[jobId]
    rows.push({
      jobId,
      title: myJobTitle(label),
      where: (label?.address ?? '').trim(),
      line: newest ? newestNoteLine(asNewest(newest), todayYmd) : MY_JOBS_NO_NOTE_LINE,
      newCount,
      newestAt: newest ? newest.createdAt : null,
    })
  }

  return rows.sort((a, b) => {
    const aNew = a.newCount > 0 ? 0 : 1
    const bNew = b.newCount > 0 ? 0 : 1
    if (aNew !== bNew) return aNew - bNew
    const aAt = a.newestAt ? Date.parse(a.newestAt) : Number.NEGATIVE_INFINITY
    const bAt = b.newestAt ? Date.parse(b.newestAt) : Number.NEGATIVE_INFINITY
    if (aAt !== bAt) return bAt - aAt
    return a.title.localeCompare(b.title) || a.jobId.localeCompare(b.jobId)
  })
}

/** *3 new*: the count a row and the heading wear. Empty at zero. */
export function newCountWords(count: number): string {
  return count > 0 ? `${count} new` : ''
}

/** How many of the rows hold something new. */
export function jobsWithNew(rows: readonly MyJobRow[]): number {
  return rows.reduce((n, r) => n + (r.newCount > 0 ? 1 : 0), 0)
}

/** What a screen reader says for a row: its title, its count when it has one, then its line. */
export function myJobRowSaid(row: MyJobRow): string {
  return [row.title, newCountWords(row.newCount), row.line].filter(Boolean).join('. ')
}

export const MY_JOBS_COPY = {
  heading: 'My jobs',
  /** Under the heading, so a first-timer knows what the list is. */
  lead: 'Every job you are on, with its newest note.',
  loading: 'Loading…',
  loadFailed: "Couldn't load your jobs",
  /** The empty state: nothing lists until the person is put on a job. */
  emptyMain: 'You are on no job right now.',
  emptyTail: 'A job lists here once you are scheduled on it.',
} as const
