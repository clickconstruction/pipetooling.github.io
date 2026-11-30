/**
 * How far a job's Sub NDA has come, on its line of **Which job?** (punch list #456, step 2). Six states, from the
 * rows the job road keeps:
 *
 *   - **Not started**: the job requires no paper built from settings, and its GC was not asked.
 *   - **Asked the GC**: the builder was sent to the job's GC, about this job or about all their jobs, and the send
 *     is still on their page.
 *   - **The GC's levels wait on you**: the GC set the levels for this job and nobody here has answered. It wins over
 *     every other state and sorts first, since it is the one that waits on the reader.
 *   - **Ask moved**: the job's GC was asked about this job, and their one live send was then moved to another job
 *     (step 3). A GC holds one send of a builder, so the line says where it went and never falls back to *Not
 *     started* in silence.
 *   - **Levels set**: the levels are kept for the job and the paper is not required yet.
 *   - **Required**: the job requires the paper, with how many of the people asked have signed.
 *
 * Today a job's levels are set by the same press that requires its paper, so the job road's rows give *Not started*,
 * *Asked the GC* and *Required*. The other two wait on the review of a GC's levels (step 4), which fills
 * `gcLevelsSentOn` and `levelsSetOn`; nothing else here changes for them.
 *
 * Pure: no React, no supabase.
 */
import { dayWithItsYear } from '../dayWithItsYear'
import { cellFor, type JobPapersRoster } from '../jobs/jobPapers'
import { val } from '../valuesInPlace'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import type { BuilderChipTone } from './builders'

export type JobPaperStandingKind = 'gc-waits' | 'required' | 'levels-set' | 'asked' | 'ask-moved' | 'not-started'

/** Of the people asked to sign the job's paper, how many have. */
export type JobPaperCounts = { signed: number; people: number }

/** What is known of one job's paper. Every day is `YYYY-MM-DD`, in the company's zone. */
export type JobPaperFacts = {
  /** The day the builder last went to the job's GC, about this job or about all their jobs. Null when it did not. */
  askedOn: string | null
  /** The day the GC's levels for this job came in, while they wait on the office. Step 4 fills it. */
  gcLevelsSentOn: string | null
  /** The day the job's levels were kept, while the paper is not required yet. Step 4 fills it. */
  levelsSetOn: string | null
  /** The job's paper built from settings, once required. `counts` is null when who has signed did not read. */
  paper: { counts: JobPaperCounts | null } | null
  /**
   * The GC was asked about this job and their one send then moved to another: the day it moved, and the job it moved
   * to by name when the list holds it. Null when nothing moved, or while the job is asked again.
   */
  askMoved: { on: string; to: string | null } | null
}

export const NO_JOB_PAPER_FACTS: JobPaperFacts = { askedOn: null, gcLevelsSentOn: null, levelsSetOn: null, paper: null, askMoved: null }

export type JobPaperStanding = {
  kind: JobPaperStandingKind
  tone: BuilderChipTone
  /** The chip at the end of the line. */
  chip: string
  /** The fact beside it, its values marked with `val`: *2 of 3 signed*, *asked Nov 29*. */
  says: string
}

export const JOB_PAPER_STANDING_CHIPS: Record<JobPaperStandingKind, { tone: BuilderChipTone; chip: string }> = {
  'gc-waits': { tone: 'warn', chip: 'The GC’s levels wait on you' },
  required: { tone: 'ok', chip: 'Required' },
  'levels-set': { tone: 'ok', chip: 'Levels set' },
  asked: { tone: 'wait', chip: 'Asked the GC' },
  'ask-moved': { tone: 'wait', chip: 'Ask moved' },
  'not-started': { tone: 'wait', chip: 'Not started' },
}

/** Which state the facts add up to. What waits on the reader wins, then how far the paper itself has come. */
export function jobPaperStandingKind(facts: JobPaperFacts): JobPaperStandingKind {
  if (facts.gcLevelsSentOn) return 'gc-waits'
  if (facts.paper) return 'required'
  if (facts.levelsSetOn) return 'levels-set'
  if (facts.askedOn) return 'asked'
  if (facts.askMoved) return 'ask-moved'
  return 'not-started'
}

function signedWords(counts: JobPaperCounts | null): string {
  if (!counts) return 'required on the job'
  if (counts.people === 0) return 'nobody to sign yet'
  if (counts.signed >= counts.people) return `all ${val('count', String(counts.people))} signed`
  return `${val('count', String(counts.signed))} of ${val('count', String(counts.people))} signed`
}

/** Where a job's paper stands: its chip, and the fact beside it. `today` gives a day in another year its year. */
export function jobPaperStanding(facts: JobPaperFacts, today: string): JobPaperStanding {
  const kind = jobPaperStandingKind(facts)
  const day = (ymd: string | null) => val('day', dayWithItsYear(ymd, today))
  const says =
    kind === 'gc-waits'
      ? `sent their levels ${day(facts.gcLevelsSentOn)}`
      : kind === 'required'
        ? signedWords(facts.paper?.counts ?? null)
        : kind === 'levels-set'
          ? `levels set ${day(facts.levelsSetOn)}`
          : kind === 'asked'
            ? `asked ${day(facts.askedOn)}`
            : kind === 'ask-moved'
              ? `the GC’s ask moved to ${facts.askMoved?.to ? val('job', facts.askMoved.to) : 'another job'} ${day(facts.askMoved?.on ?? null)}`
              : 'no secrecy paper yet'
  return { kind, ...JOB_PAPER_STANDING_CHIPS[kind], says }
}

/**
 * The list's order: a job whose GC waits on the reader first, then the order it was handed, which is newest first.
 * A job with no facts read yet keeps its place.
 */
export function jobsWaitingFirst<T extends { id: string }>(jobs: ReadonlyArray<T>, facts: ReadonlyMap<string, JobPaperFacts>): T[] {
  const waits = (j: T) => (facts.get(j.id)?.gcLevelsSentOn ? 0 : 1)
  return jobs.map((job, at) => ({ job, at })).sort((a, b) => waits(a.job) - waits(b.job) || a.at - b.at).map((x) => x.job)
}

/**
 * Of the people a job's roster asks to sign its papers built from settings, how many have signed every one. A person
 * not asked a paper, a sub on a site's paper, is not counted for it.
 */
export function jobPaperCountsFromRoster(roster: JobPapersRoster, builtPaperIds: ReadonlyArray<string>): JobPaperCounts {
  let people = 0
  let signed = 0
  for (const person of roster.people) {
    const asked = builtPaperIds.map((id) => cellFor(person, id)).filter((cell) => cell.asked !== false)
    if (asked.length === 0) continue
    people += 1
    if (asked.every((cell) => cell.status === 'signed')) signed += 1
  }
  return { signed, people }
}

/** A job's required paper built from settings, as far as the list reads it. */
export type BuiltPaperRow = { id: string; job_id: string }
/** A live send of the builder to a GC: who, the job it is about or null for all their jobs, and when. `id` ties its sent copies to it. */
export type LiveSendRow = { id?: string; customer_id: string | null; about_job_id: string | null; sent_at: string }
/**
 * One email of a send, as Sent copies keeps it (`sent_documents`): the send it was, and the job it was about then, or
 * no job for all the GC's jobs. A send that later moved keeps its earlier copies, which is how a job that lost its
 * ask is known.
 */
export type SentCopyRow = { source_id: string | null; job_ids: string[] | null; sent_at: string }

/** The built papers of each job, by job. */
export function builtPapersByJob(rows: ReadonlyArray<BuiltPaperRow>): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const r of rows) out.set(r.job_id, [...(out.get(r.job_id) ?? []), r.id])
  return out
}

/**
 * Each job's facts, from what was read. A send about the job itself says when its GC was asked; with none, a send to
 * its GC about all their jobs does. `counts` holds who signed for the jobs whose roster read. `copies` are the sent
 * copies of the live sends: a job that one of them was about, whose send is about another job now, lost its ask.
 */
export function jobPaperFactsFrom(input: {
  jobs: ReadonlyArray<{ id: string; gcCustomerId: string | null; name?: string }>
  built: ReadonlyArray<BuiltPaperRow>
  counts: ReadonlyMap<string, JobPaperCounts>
  sends: ReadonlyArray<LiveSendRow>
  copies?: ReadonlyArray<SentCopyRow>
}): Map<string, JobPaperFacts> {
  const builtOf = builtPapersByJob(input.built)
  const newest = (rows: ReadonlyArray<LiveSendRow>): LiveSendRow | null => [...rows].sort((a, b) => a.sent_at.localeCompare(b.sent_at)).pop() ?? null
  const nameOf = new Map(input.jobs.map((j) => [j.id, (j.name ?? '').trim()] as const))
  const copies = input.copies ?? []
  /** True when one of the send's emails was about this job, or about all the GC's jobs. */
  const wasAbout = (send: LiveSendRow, jobId: string) => send.id != null && copies.some((c) => c.source_id === send.id && ((c.job_ids ?? []).length === 0 || (c.job_ids ?? []).includes(jobId)))
  const out = new Map<string, JobPaperFacts>()
  for (const job of input.jobs) {
    const about = newest(input.sends.filter((s) => s.about_job_id === job.id))
    const theirs = job.gcCustomerId ? input.sends.filter((s) => s.customer_id === job.gcCustomerId) : []
    const all = newest(theirs.filter((s) => s.about_job_id == null))
    const asked = about ?? all
    // Their one send is about another job now, and it was about this one before.
    const moved = asked ? null : newest(theirs.filter((s) => s.about_job_id != null && s.about_job_id !== job.id && wasAbout(s, job.id)))
    out.set(job.id, {
      askedOn: asked ? calendarYmdInAppTzFromIso(asked.sent_at) : null,
      gcLevelsSentOn: null,
      levelsSetOn: null,
      paper: builtOf.has(job.id) ? { counts: input.counts.get(job.id) ?? null } : null,
      askMoved: moved ? { on: calendarYmdInAppTzFromIso(moved.sent_at), to: (moved.about_job_id ? nameOf.get(moved.about_job_id) : '') || null } : null,
    })
  }
  return out
}
