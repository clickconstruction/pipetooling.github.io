/**
 * The Sub NDA, job first (punch list #456, step 1). The builder opened on its own words: the map, the walk and
 * Publish. It asked for no job and made no paper. The owner's order is the job, then the levels, then the paper, then
 * the people who sign, so the builder now opens on **Which job?**. Picking a job opens that job's own settings
 * window, the road that makes a job's paper (punch list #389). The screen that was here is the builder's standard
 * words, behind one quiet press at the foot.
 *
 * The address keeps which of the two is open, so a reload and the browser's Back land where the person was:
 *
 *   - `?tab=builder&builder=sub-nda` is Which job?
 *   - `?tab=builder&builder=sub-nda&job=<id>` is Which job? with that job picked: its window, or the second step
 *   - `?tab=builder&builder=sub-nda&job=<id>&set=mine` is the picked job's window, opened from the second step
 *   - `?tab=builder&builder=sub-nda&words=standard` is the standard words
 *
 * An address that names a side (`side=share`) is the standard words too: a link made before this change opened the
 * builder's Share side, and it still does.
 *
 * Pure: no React, no supabase.
 */
import { KEPT_WINDOW_SETTINGS_HREF, KEPT_WINDOW_WORDS } from '../contracts/keptPaperWindow'
import type { JobSettingsPaper } from '../jobs/jobPaperSettingsIo'
import { jobBuildDoor, type JobBuildPaper } from '../jobs/jobBuildDoor'
import { pickablePapers, type BookPaperRow, type JobRequiredPaper } from '../jobs/jobPapers'
import { val } from '../valuesInPlace'
import { BUILDER_SIDE_PARAM } from './builderSide'

/** The two screens of a builder that opens on the job. */
export type JobFirstScreen = 'jobs' | 'words'

/** The address's key for the standard words, and the one value that opens them. */
export const BUILDER_WORDS_PARAM = 'words'
export const BUILDER_WORDS_STANDARD = 'standard'
/** The address's key for the picked job. */
export const BUILDER_JOB_PARAM = 'job'
/** The address's key for who sets the picked job's levels, and the one value: the person at the screen. */
export const BUILDER_SET_PARAM = 'set'
export const BUILDER_SET_MINE = 'mine'

const params = (search: string | URLSearchParams): URLSearchParams => (typeof search === 'string' ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search) : new URLSearchParams(search))

/** The screen the address asks for. Anything but the standard words' key, or a side, is Which job?. */
export function jobFirstScreenFromSearch(search: string | URLSearchParams): JobFirstScreen {
  const p = params(search)
  return p.get(BUILDER_WORDS_PARAM) === BUILDER_WORDS_STANDARD || p.has(BUILDER_SIDE_PARAM) ? 'words' : 'jobs'
}

/**
 * The address with a screen on it. Which job? drops the standard words' key and the side, so its address has one
 * form. The standard words drop the picked job: its window is not open under them. Every other key is kept.
 */
export function withJobFirstScreen(search: string | URLSearchParams, screen: JobFirstScreen): URLSearchParams {
  const next = params(search)
  if (screen === 'words') {
    next.set(BUILDER_WORDS_PARAM, BUILDER_WORDS_STANDARD)
    next.delete(BUILDER_JOB_PARAM)
    next.delete(BUILDER_SET_PARAM)
  } else {
    next.delete(BUILDER_WORDS_PARAM)
    next.delete(BUILDER_SIDE_PARAM)
  }
  return next
}

/** The job whose window the address opens, or null. Read only on Which job?. */
export function pickedJobFromSearch(search: string | URLSearchParams): string | null {
  if (jobFirstScreenFromSearch(search) !== 'jobs') return null
  const id = (params(search).get(BUILDER_JOB_PARAM) ?? '').trim()
  return id || null
}

/**
 * The address with a job picked, or with none for null. Who sets the levels belongs to the job that was picked, so a
 * pick starts without it. Every other key is kept.
 */
export function withPickedJob(search: string | URLSearchParams, jobId: string | null): URLSearchParams {
  const next = params(search)
  if (jobId) next.set(BUILDER_JOB_PARAM, jobId)
  else next.delete(BUILDER_JOB_PARAM)
  next.delete(BUILDER_SET_PARAM)
  return next
}

/** True when the address says the person sets the picked job's levels themselves: its window is open. */
export function setMineFromSearch(search: string | URLSearchParams): boolean {
  return pickedJobFromSearch(search) != null && params(search).get(BUILDER_SET_PARAM) === BUILDER_SET_MINE
}

/** The address with **Set them myself** pressed, or taken back. Every other key is kept. */
export function withSetMine(search: string | URLSearchParams, on: boolean): URLSearchParams {
  const next = params(search)
  if (on) next.set(BUILDER_SET_PARAM, BUILDER_SET_MINE)
  else next.delete(BUILDER_SET_PARAM)
  return next
}

/** The four steps, in the order the work goes. The first is this screen, and the other three are the job's window. */
export const JOB_FIRST_STEPS: ReadonlyArray<{ n: number; name: string; says: string }> = [
  { n: 1, name: 'Which job?', says: 'Pick the job this paper is for.' },
  { n: 2, name: 'Who sets the levels?', says: 'You walk the steps for that job, or you ask its GC.' },
  { n: 3, name: 'Review the paper', says: 'Each topic with its level, and the blanks.' },
  { n: 4, name: 'Require it on the job', says: 'The people brought onto the job sign before it opens for them.' },
]

export const JOB_FIRST_WORDS = {
  step: 'Which job?',
  lead: 'Pick the job this paper is for. Each line says how far its paper has come.',
  /** Over the steps that the job's window holds. */
  after: 'After you pick a job',
  reading: 'Reading the jobs',
  readFailed: 'The jobs did not read.',
  find: 'Find a job by its address',
  findHint: 'Find a job by its address, name, number or GC',
  /** While the box looks through every job, and when that read fails. */
  finding: 'Looking through every job…',
  findFailed: 'The other jobs did not read.',
  /** When how far each paper has come does not read. The list still draws, with no chip. */
  standingFailed: 'How far each paper has come did not read.',
  /** The noun of the list, for its empty words. */
  noun: 'jobs',
  /** With no job that names a GC. The press goes where a job gets one. */
  none: 'No job names a GC yet.',
  noneNext: 'Open Jobs',
  noneTail: 'to name the GC on a job.',
  noneTo: '/jobs',
  opening: 'Opening…',
  openFailed: 'The job’s papers did not read.',
  /** A job whose name is blank. */
  noName: 'A job with no name',
  /** The line over the quiet press at the foot. */
  standardLead: 'The words every job starts from are set rarely, and apart from any job.',
  standardPress: 'Change the builder’s standard words',
  /** On the standard words: what they are, and that no job's paper reads them yet. */
  standardTitle: 'The builder’s standard words',
  standardNote: 'These words are what a GC walks on the builder’s link. They do not reach a job’s paper yet. A job’s paper is built from its Contract library entry.',
  /** The way back from the standard words. */
  back: 'Which job?',
  /** On the picked job's line while the second step shows, and the press that lets it go. */
  picked: 'Picked',
  pickAnother: 'Pick another job',
} as const

/** A job on the list, as the screen reads it. */
export type JobFirstJob = {
  id: string
  name: string
  /** The job's number as the office says it. Empty when it has none. */
  number: string
  address: string
  /** The customer who is the job's GC, or null. A send to them about all their jobs covers this job. */
  gcCustomerId: string | null
  /** The GC's name. Empty when the job names none, or the name did not read. */
  gcName: string
  /** When the job was made, for newest first. */
  createdAt: string | null
}

/** A row of `jobs_ledger`, as far as the list reads it. */
export type JobFirstJobRow = { id: string; job_name: string | null; job_address: string | null; hcp_number: string | null; click_number: string | null; gc_customer_id: string | null; created_at: string | null }

/** A job's row and its GC's name, as the list keeps it. */
export function jobFirstJobFromRow(row: JobFirstJobRow, gcNames: ReadonlyMap<string, string>): JobFirstJob {
  return {
    id: row.id,
    name: (row.job_name ?? '').trim(),
    number: (row.hcp_number ?? '').trim() || (row.click_number ?? '').trim(),
    address: (row.job_address ?? '').trim(),
    gcCustomerId: row.gc_customer_id,
    gcName: (row.gc_customer_id ? gcNames.get(row.gc_customer_id) : '') ?? '',
    createdAt: row.created_at,
  }
}

/** Newest first. A job with no date goes last, and two of one date keep a steady order. */
export function jobsNewestFirst(jobs: ReadonlyArray<JobFirstJob>): JobFirstJob[] {
  return [...jobs].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

const fold = (words: string): string => words.toLowerCase().replace(/\s+/g, ' ').trim()

/** The jobs the box leaves: every typed word is in the job's name, number, address or GC. Nothing typed leaves them all. */
export function jobsMatching(jobs: ReadonlyArray<JobFirstJob>, typed: string): JobFirstJob[] {
  const words = fold(typed).split(' ').filter(Boolean)
  if (words.length === 0) return [...jobs]
  return jobs.filter((j) => {
    const hay = fold(`${j.name} ${j.number} ${j.address} ${j.gcName}`)
    return words.every((w) => hay.includes(w))
  })
}

/**
 * The line over the list: how many jobs it shows, each count marked as a value. A list that read its limit says so,
 * since an older job is not on it.
 */
export function jobFirstCountWords(shown: number, total: number, limit: number, typed: string): string {
  const jobs = (n: number) => (n === 1 ? 'job' : 'jobs')
  if (typed.trim()) return `${val('count', String(shown))} of ${val('count', String(total))} ${jobs(total)} with a GC.`
  if (total >= limit) return `The newest ${val('count', String(total))} jobs with a GC.`
  return `${val('count', String(total))} ${jobs(total)} with a GC, newest first.`
}

/**
 * What a job's line leads with: its address, since a job happens at an address (the owner, 2026-11-30). A job with no
 * address on file leads with its name.
 */
export function jobFirstHead(job: JobFirstJob): string {
  return job.address.trim() || job.name.trim() || JOB_FIRST_WORDS.noName
}

/**
 * The line under it: the job's name when the address leads, its number, its GC, and how far its paper has come.
 * `says` is the standing's fact, its values marked with `val`, so the line is drawn with `ValueSentence`.
 */
export function jobFirstLine(job: JobFirstJob, says = ''): string {
  const name = job.address.trim() ? job.name.trim() : ''
  return [name, job.number ? `Job ${job.number}` : '', job.gcName ? `GC: ${job.gcName}` : 'No GC on this job', says].filter(Boolean).join(' · ')
}

/** How many letters the box takes before it looks through every job. */
export const JOB_FIRST_FIND_MIN = 2

/** The jobs a find through every job adds: those the list does not already hold. */
export function otherJobs(found: ReadonlyArray<JobFirstJob>, listed: ReadonlyArray<JobFirstJob>): JobFirstJob[] {
  const have = new Set(listed.map((j) => j.id))
  return found.filter((j) => !have.has(j.id))
}

/** Over the jobs a find added: how many, the count marked as a value. */
export function otherJobsWords(n: number): string {
  return `${val('count', String(n))} other ${n === 1 ? 'job' : 'jobs'}, with no GC or older than the list.`
}

/** What a picked job's window is opened for: the shape `JobPaperSettingsWindow` takes. */
export type JobFirstTarget = { kind: 'first'; bookDocumentId: string; paperName: string } | { kind: 'change'; paper: JobSettingsPaper; paperName: string }

/** A pick that opens nothing: why, in lines, and the page that mends it. */
export type JobFirstHeld = { kind: 'held'; lines: string[]; door: { label: string; to: string } | null }

/** What a pick does: open the window, ask which of several papers, or say why nothing opens. */
export type JobFirstDoor = { kind: 'window'; target: JobFirstTarget } | { kind: 'choose'; papers: JobBuildPaper[] } | JobFirstHeld

/** What was read for a picked job: the library, the papers the job requires, and what it set on those built from settings. */
export type JobFirstPick = { book: ReadonlyArray<BookPaperRow>; live: ReadonlyArray<JobRequiredPaper>; set: ReadonlyArray<JobSettingsPaper> }

const NO_NAME = 'This job’s paper'

/** A built paper's name: as the job's list says it, then as the library does. */
function setPaperName(pick: JobFirstPick, paper: JobSettingsPaper): string {
  const live = pick.live.find((p) => p.id === paper.requiredPaperId)?.paperName.trim()
  if (live) return live
  const book = pick.book.find((d) => d.id === paper.bookDocumentId)?.document_name.trim()
  return book || NO_NAME
}

/**
 * What picking a job does. A job that already requires a paper built from settings opens on it, to change it. A job
 * with none opens the one paper the library can build, as the job's own **Build one from settings** does. More than
 * one either way asks which.
 */
export function jobFirstDoor(pick: JobFirstPick): JobFirstDoor {
  if (pick.set.length === 1) return { kind: 'window', target: { kind: 'change', paper: pick.set[0]!, paperName: setPaperName(pick, pick.set[0]!) } }
  if (pick.set.length > 1) return { kind: 'choose', papers: pick.set.map((p) => ({ bookDocumentId: p.requiredPaperId, paperName: setPaperName(pick, p) })) }
  const door = jobBuildDoor(pick.book, pickablePapers(pick.book, pick.live))
  if (door.kind === 'open') return { kind: 'window', target: { kind: 'first', bookDocumentId: door.paper.bookDocumentId, paperName: door.paper.paperName } }
  if (door.kind === 'choose') return { kind: 'choose', papers: door.papers }
  // The library has a paper to build, and the job already requires a paper of its name with no settings.
  if (door.kind === 'on-job') return { kind: 'held', lines: [`This job already requires ${namesListed(door.names)}, with no settings.`, 'Take it off on the job’s Documents tab first.'], door: null }
  return JOB_FIRST_NO_LIBRARY
}

/**
 * The Contract library holds no paper built from settings: what one takes, and the page that makes one. A pick says
 * it, and since step 2 the screen says it once at its top, before any pick.
 */
export const JOB_FIRST_NO_LIBRARY: JobFirstHeld = { kind: 'held', lines: [KEPT_WINDOW_WORDS.none, KEPT_WINDOW_WORDS.noneTakes], door: { label: KEPT_WINDOW_WORDS.openSettings, to: KEPT_WINDOW_SETTINGS_HREF } }

/** True when the library holds a paper a job can build from settings: not a customer's contract, not a flow's own paper. */
export function libraryBuilds(rows: ReadonlyArray<{ audience?: string | null; flow_kind?: string | null }>): boolean {
  return rows.some((d) => d.audience !== 'customer' && !d.flow_kind)
}

/** True when a pick's note is the library's own, which the top of the screen already says. */
export function sameHeld(a: JobFirstHeld, b: JobFirstHeld): boolean {
  return a.lines.join('\n') === b.lines.join('\n')
}

const namesListed = (names: ReadonlyArray<string>): string => (names.length <= 1 ? (names[0] ?? 'that paper') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/**
 * True when a pick opens the job's window at once: the job already requires its paper, so its levels are set and
 * there is nothing to ask. Any other pick shows the second step, *Who sets the levels?* (`jobFirstAsk.ts`).
 */
export function pickOpensWindow(door: JobFirstDoor): boolean {
  return door.kind === 'window' && door.target.kind === 'change'
}

/** The target for the paper picked from *Which paper?*: one the job already set, by its row, or one to build, by its library entry. */
export function jobFirstTargetOf(pick: JobFirstPick, picked: JobBuildPaper): JobFirstTarget {
  const set = pick.set.find((p) => p.requiredPaperId === picked.bookDocumentId)
  return set ? { kind: 'change', paper: set, paperName: picked.paperName } : { kind: 'first', bookDocumentId: picked.bookDocumentId, paperName: picked.paperName }
}
