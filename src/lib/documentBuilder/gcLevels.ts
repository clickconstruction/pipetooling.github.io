/**
 * Where a GC's levels for a job stand (punch list #456, step 4): the picks a GC sent for one job, the office's answer
 * to them, and the state a job's line reads from the two.
 *
 * The picks are `document_builder_picks`, which keeps the job they were made for on its own row (`about_job_id`). The
 * answers are `job_paper_level_answers`: kept, with the levels as the office kept them, or declined, with why. Both
 * are from `20261130072500_job_paper_level_answers.sql`, and the database decides every rule.
 *
 * *Waiting* is worked out and never stored: the newest picks made for a job, with no answer standing. Older picks
 * for the same job were overtaken by the GC's own later send. Picks that name no job wait on no job.
 *
 * Pure: no React, no supabase. The reads and the write are `gcLevelsIo.ts`. The match of the picks onto a job's
 * settings list is `gcLevelsReview.ts`.
 */
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import type { PaperPicks } from '../contracts/paperSettings'
import type { PaperSettings } from './documentBuilder'
import { picksSettingsFrom } from './gcPicks'

/** Where a GC's levels stand on a job. `none`: no GC has sent levels for it. */
export type GcLevelsState = 'none' | 'waiting' | 'kept' | 'declined'

/** One send of picks made for a job. */
export interface GcLevelsPicks {
  id: string
  jobId: string
  /** The builder they walked, by its key. Empty when the send could not be read. */
  builderKey: string
  /** The GC's name. Empty when the customer could not be read. */
  customerName: string
  /** The builder's revision they walked. */
  revision: number
  settings: PaperSettings
  sentAt: string
}

/** The office's answer to one send of picks. */
export interface GcLevelsAnswer {
  id: string
  picksId: string
  jobId: string
  answer: 'kept' | 'declined'
  /** A keep: the Contract library paper the levels were put on, the levels and the basis. */
  bookDocumentId: string | null
  picks: PaperPicks | null
  basis: string | null
  declineWhy: string
  decidedByName: string
  decidedAt: string
  /** Set when the answer was undone, and the picks wait again. */
  undoneAt: string | null
}

/** A job's newest picks and the answer that stands on them. */
export interface JobGcLevels {
  jobId: string
  state: Exclude<GcLevelsState, 'none'>
  picks: GcLevelsPicks
  /** Null while the levels wait. */
  answer: GcLevelsAnswer | null
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** One row of `document_builder_picks` made for a job. Null when it names no job or does not read as picks. */
export function gcLevelsPicksFrom(raw: unknown, send: { builderKey: string; customerName: string } | null): GcLevelsPicks | null {
  if (!isObject(raw)) return null
  const settings = picksSettingsFrom(raw.settings)
  if (typeof raw.id !== 'string' || typeof raw.about_job_id !== 'string' || typeof raw.revision !== 'number' || typeof raw.sent_at !== 'string' || !settings) return null
  return { id: raw.id, jobId: raw.about_job_id, builderKey: send?.builderKey ?? '', customerName: (send?.customerName ?? '').trim(), revision: raw.revision, settings, sentAt: raw.sent_at }
}

function picksOf(v: unknown): PaperPicks | null {
  if (!isObject(v)) return null
  const out: PaperPicks = {}
  for (const [k, x] of Object.entries(v)) if (typeof x === 'string') out[k] = x
  return out
}

/** One row of `job_paper_level_answers`. Null when it does not read as an answer: a keep with no levels is no keep. */
export function gcLevelsAnswerFrom(raw: unknown): GcLevelsAnswer | null {
  if (!isObject(raw)) return null
  const answer = raw.answer === 'kept' || raw.answer === 'declined' ? raw.answer : null
  if (typeof raw.id !== 'string' || typeof raw.picks_id !== 'string' || typeof raw.job_id !== 'string' || typeof raw.decided_at !== 'string' || !answer) return null
  const picks = answer === 'kept' ? picksOf(raw.settings) : null
  if (answer === 'kept' && !picks) return null
  return {
    id: raw.id,
    picksId: raw.picks_id,
    jobId: raw.job_id,
    answer,
    bookDocumentId: typeof raw.book_document_id === 'string' ? raw.book_document_id : null,
    picks,
    basis: typeof raw.basis === 'string' && raw.basis !== '' ? raw.basis : null,
    declineWhy: text(raw.decline_why).trim(),
    decidedByName: text(raw.decided_by_name).trim(),
    decidedAt: raw.decided_at,
    undoneAt: typeof raw.undone_at === 'string' ? raw.undone_at : null,
  }
}

const newer = (a: GcLevelsPicks, b: GcLevelsPicks): boolean => a.sentAt > b.sentAt || (a.sentAt === b.sentAt && a.id > b.id)

/**
 * Each job's newest picks from one builder, with the answer that stands on them. Picks from another builder are left
 * out. An undone answer is history: the picks it answered wait again. The database orders the picks the same way
 * (`job_paper_levels_decide`), so the picks this calls newest are the ones it will answer.
 */
export function gcLevelsByJob(picks: ReadonlyArray<GcLevelsPicks>, answers: ReadonlyArray<GcLevelsAnswer>, builderKey: string): Map<string, JobGcLevels> {
  const newest = new Map<string, GcLevelsPicks>()
  for (const p of picks) {
    if (p.builderKey !== builderKey) continue
    const held = newest.get(p.jobId)
    if (!held || newer(p, held)) newest.set(p.jobId, p)
  }
  const out = new Map<string, JobGcLevels>()
  for (const [jobId, p] of newest) {
    const answer = answers.find((a) => a.picksId === p.id && a.undoneAt == null) ?? null
    out.set(jobId, { jobId, state: answer ? answer.answer : 'waiting', picks: p, answer })
  }
  return out
}

/** A job's state, for its line. A job with no picks reads `none`. */
export function gcLevelsStateOf(byJob: ReadonlyMap<string, JobGcLevels>, jobId: string): GcLevelsState {
  return byJob.get(jobId)?.state ?? 'none'
}

/** The jobs whose levels wait, the longest wait first. */
export function waitingGcLevels(byJob: ReadonlyMap<string, JobGcLevels>): JobGcLevels[] {
  return [...byJob.values()].filter((j) => j.state === 'waiting').sort((a, b) => a.picks.sentAt.localeCompare(b.picks.sentAt) || a.jobId.localeCompare(b.jobId))
}

const dayOf = (iso: string | null | undefined): string => {
  const ymd = iso ? calendarYmdInAppTzFromIso(iso) : ''
  return ymd ? formatWorkDateYmdMonthDayShort(ymd) : ''
}

export interface GcLevelsStandingWords {
  /** Who set the levels: the GC's name, or *The GC*. */
  who: string
  /** The day they were sent, as *Nov 28*. Empty when the day cannot be read. */
  sentDay: string
  /** The review's first line: *Step 2 is done. Tumblebrook Construction set the levels.* */
  head: string
  /** What the office answered, with who and when. Empty while the levels wait. */
  answered: string
  /** Why they were declined, in the office's words. Empty when none was typed, and on a keep. */
  why: string
  /** Said when the picks were made on a revision before the one published now. Empty when they match. */
  older: string
}

/** The words of a job's levels, for its line and for the head of the review. `revision` is the builder's published revision now. */
export function gcLevelsStandingWords(job: JobGcLevels, revision: number): GcLevelsStandingWords {
  const who = job.picks.customerName || 'The GC'
  const a = job.answer
  const by = a?.decidedByName ? ` by ${a.decidedByName}` : ''
  const on = dayOf(a?.decidedAt) ? ` on ${dayOf(a?.decidedAt)}` : ''
  return {
    who,
    sentDay: dayOf(job.picks.sentAt),
    head: `Step 2 is done. ${who} set the levels.`,
    answered: !a ? '' : a.answer === 'kept' ? `Kept${by}${on}.` : `Declined${by}${on}.`,
    why: a?.answer === 'declined' ? a.declineWhy : '',
    older: job.picks.revision < revision ? `Picked on revision ${job.picks.revision}. The builder is on revision ${revision} now.` : '',
  }
}

/** The words of the card that reads one job's levels, around the review. */
export const GC_LEVELS_CARD_WORDS = {
  step: 'Review the paper',
  reading: "Reading the GC's levels",
  readFailed: "The GC's levels did not read.",
  notPublished: 'The builder is not published. Its levels cannot be named.',
} as const

/** The decline's window, as the office reads it. */
export const GC_LEVELS_DECLINE_WORDS = {
  title: "Decline the GC's levels?",
  line: 'Nothing goes on the paper. Their levels stop waiting on you.',
  whyLabel: 'Why, for our record',
  confirm: 'Decline their levels',
  needWhy: 'Type why first.',
} as const

/** The reason of a decline as it is sent: the typed words with the spaces at their ends cut. Null when there are none. */
export function gcLevelsDeclineWhy(typed: string | null | undefined): string | null {
  const words = (typed ?? '').trim()
  return words ? words.slice(0, 500) : null
}

/** What the office reads once it has answered, as the toast says it. */
export function gcLevelsDecidedWords(answer: 'kept' | 'declined'): string {
  return answer === 'kept' ? 'The levels are kept. Require the paper on the job when you are ready.' : "The GC's levels are declined."
}
