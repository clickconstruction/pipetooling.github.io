/**
 * Permits, one call for every job (punch list #465, step 3): the rules behind the call's screen on a
 * company's profile. Every open job is a row with four answers, one press saves one call and an answer
 * on each job, and a job with no answer stays where it is. No React, no Supabase.
 *
 * What an answer does is held to where the job already stands, so a call never undoes a better answer:
 *   - *Open to us* sends the job to Pursuing, and does nothing to one that is there already.
 *   - *Has a plumber* closes the job, and does nothing to one a plumber already closed.
 *   - *Not out to bid yet* sends a job on the skim or under Investigating to Investigating with a day to
 *     look again. A job we pursue or have closed stays where it is.
 *   - *Did not come up* moves nothing. It is said in the call's own line, so the next caller knows.
 *
 * A call with a job *Open to us* also answers the name on Market's call list as Pursuing, the row
 * Market's own Pursue press writes (the owner's answer of 2026-12-07). Any other call leaves that list alone.
 */
import { formatErrorMessage } from '../../utils/errorHandling'
import { countedLabel, pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import type { ProfileJob } from './builderProfile'
import type { BuilderRow } from './permitBuilders'
import { lookAgainOn } from './permitCallList'
import { defaultLookAgainYmd, shortDay, type PermitLeadRole } from './permitResearch'

/** The four answers, in the order the screen draws them. */
export const CALL_ANSWERS = ['open', 'plumber', 'not_yet', 'not_raised'] as const
export type CallAnswer = (typeof CALL_ANSWERS)[number]
export const CALL_ANSWER_WORDS: Record<CallAnswer, string> = { open: 'Open to us', plumber: 'Has a plumber', not_yet: 'Not out to bid yet', not_raised: 'Did not come up' }

/** The answers pressed so far, by the job's permit. */
export type CallAnswers = Readonly<Record<string, CallAnswer>>

/** A press on an answer: it lights, and a second press on the lit one takes it off. */
export function pressAnswer(got: CallAnswers, jobId: string, answer: CallAnswer): CallAnswers {
  const next: Record<string, CallAnswer> = { ...got }
  if (next[jobId] === answer) delete next[jobId]
  else next[jobId] = answer
  return next
}

/** What the save writes on a job: a pursue, a close, a closer look, or nothing. */
export type CallAct = 'pursue' | 'close' | 'look' | 'none'

/** One answered job, with what the save will do to it. */
export type CallStep = { jobId: string; answer: CallAnswer; act: CallAct }

/** What an answer does to a job that stands where this one does. */
export function callActOf(answer: CallAnswer, standing: ProfileJob['standing']): CallAct {
  if (answer === 'open') return standing.place === 'pursuing' ? 'none' : 'pursue'
  if (answer === 'plumber') return standing.place === 'closed' && standing.why === 'plumber' ? 'none' : 'close'
  if (answer === 'not_yet') return standing.place === 'skim' || standing.place === 'kept' ? 'look' : 'none'
  return 'none'
}

/** The answered jobs in the page's own order. A job that left the list since its press is dropped. */
export function callSteps(jobs: readonly ProfileJob[], got: CallAnswers): CallStep[] {
  return jobs.flatMap((j) => {
    const answer = got[j.id]
    return answer ? [{ jobId: j.id, answer, act: callActOf(answer, j.standing) }] : []
  })
}

/** The press on the profile: "Call about all 5 jobs", "Call about their job". */
export function callPressLabel(jobs: number): string {
  return jobs === 1 ? 'Call about their job' : `Call about all ${jobs} jobs`
}

/** The save's own words: "Save the call", then "Save the call and 2 answers". Dead with none. */
export function callSaveLabel(answered: number): string {
  return answered <= 0 ? 'Save the call' : `Save the call and ${answered} ${pluralNoun('answer', answered)}`
}

const isAre = (n: number): string => (n === 1 ? 'is' : 'are')

/**
 * The line beside the save, before it is pressed: what the save will do, a sentence an effect, and
 * how many jobs are left as they are. Values are marked for `ValueSentence`.
 */
export function callSayWords(jobs: readonly ProfileJob[], got: CallAnswers): string {
  const steps = callSteps(jobs, got)
  if (steps.length === 0) return 'Nothing answered yet.'
  const count = (act: CallAct): number => steps.filter((s) => s.act === act).length
  const pursue = count('pursue')
  const close = count('close')
  const look = count('look')
  const out: string[] = []
  if (pursue > 0) out.push(`${val('pursue', String(pursue))} ${pluralNoun('job', pursue)} ${isAre(pursue)} open to us and would go to Pursuing.`)
  if (close > 0) out.push(`${val('close', String(close))} ${close === 1 ? 'has' : 'have'} a plumber and would be closed.`)
  if (look > 0) out.push(`${val('look', String(look))} ${isAre(look)} not out to bid yet and would go to Investigating.`)
  const said = steps.length - pursue - close - look
  if (said > 0) out.push(`${val('said', String(said))} ${said === 1 ? 'answer moves' : 'answers move'} nothing and ${said === 1 ? 'is' : 'are'} kept in the call’s line.`)
  const left = jobs.length - steps.length
  if (left > 0) out.push(`${val('left', String(left))} left with no answer ${left === 1 ? 'stays where it is' : 'stay where they are'}.`)
  return out.join(' ')
}

/** After the save: "Saved. One call on Sable Creek Construction, and 2 answers on its jobs." */
export function callSavedWords(name: string, answered: number): string {
  return `Saved. One call on ${val('name', name)}, and ${val('answered', String(answered))} ${pluralNoun('answer', answered)} on its jobs.`
}

/** The words a job's answer is kept with, so the ledger says it came from a call. */
export const CALL_VERDICT_REASON: Record<Exclude<CallAct, 'none'>, string> = {
  pursue: 'Open to us, said on a call about all their jobs.',
  close: 'Has a plumber, said on a call about all their jobs.',
  look: 'Not out to bid yet, said on a call about all their jobs.',
}

/** The day a job that is not out to bid yet is looked at again: the Investigate press's own default. */
export function callLookAgainOn(todayYmd: string): string {
  return defaultLookAgainYmd(todayYmd)
}

/** What a job is called in the call's line: its street, or its title where the permit gives none. */
function jobShort(job: Pick<ProfileJob, 'title' | 'address'>): string {
  return job.address === 'No address on the permit' ? job.title : job.address
}

/**
 * The call's one line on the lead, as the calling deck's Answered writes one: how many jobs it was
 * about, then each answer with its jobs. "Called about 5 jobs. Open to us: 12 Tanner Row. Did not come
 * up: 4 Mill Street."
 */
export function callNoteWords(jobs: readonly ProfileJob[], got: CallAnswers): string {
  const out = [`Called about ${jobs.length === 1 ? 'their job' : `${jobs.length} jobs`}.`]
  for (const answer of CALL_ANSWERS) {
    const named = jobs.filter((j) => got[j.id] === answer).map(jobShort)
    if (named.length > 0) out.push(`${CALL_ANSWER_WORDS[answer]}: ${named.join(' · ')}.`)
  }
  const silent = jobs.filter((j) => got[j.id] == null).length
  if (silent > 0) out.push(`No answer on ${silent} more.`)
  return out.join(' ')
}

/** Who the company is when the call's lead is made, from the kind on its sheet. A GC where none is set. */
export function callLeadRole(row: Pick<BuilderRow, 'kind'>): PermitLeadRole {
  return row.kind === 'owner' || row.kind === 'developer' ? 'owner' : row.kind === 'architect' ? 'architect' : 'gc'
}

/** Under the role box: where the call is logged. */
export function callLandsWords(deckWords: string): string {
  return `The call is logged on their lead on the ${deckWords} deck. A lead of the same name is reused, and one is made when there is none.`
}

/** After a save, where the call went: "A lead was made for them on the Customers deck." or "It is on their lead on the Customers deck." */
export function callLeadWords(made: boolean, deckWords: string): string {
  return made ? `A lead was made for them on the ${deckWords} deck.` : `It is on their lead on the ${deckWords} deck.`
}

/** A job the save could not write, with the reason. */
export type CallFailure = { jobId: string; reason: string }

/**
 * What a save did: the lead, whether it was made, the jobs written and the jobs that failed. `market` is the
 * job Market's call list was answered about, null when the call marked nothing there, and `marketFailed` is
 * the reason when that one write was refused.
 */
export type CallOutcome = { prospectId: string; made: boolean; written: string[]; failed: CallFailure[]; market: string | null; marketFailed: string | null }

// ---------- Market's call list ----------

/**
 * The job Market's call list is answered about: the first job of the call that is open to us and stands in
 * Pursuing after the save, one the save pursued or one we already pursued. Null when no job is open to us,
 * or when every pursue failed: the list is marked on the press that keeps the answer.
 */
export function callMarketJob(steps: readonly CallStep[], failed: readonly CallFailure[]): string | null {
  const lost = new Set(failed.map((f) => f.jobId))
  return steps.find((s) => s.answer === 'open' && !lost.has(s.jobId))?.jobId ?? null
}

/** Whether the answers lit so far would mark the name on Market's call list. */
export function callMarksMarket(steps: readonly CallStep[]): boolean {
  return steps.some((s) => s.answer === 'open')
}

/** Under the save, before it is pressed, while a job is lit *Open to us*. */
export const CALL_MARKET_SAY = 'A job open to us also takes them off Market’s call list, as Pursuing.'

/** The day Market's list may offer the name again: the day its own Pursue press sets. */
export function callMarketLookAgainOn(todayYmd: string): string {
  return lookAgainOn('pursue', todayYmd)
}

/** After the save: "Market’s call list reads them as Pursuing. It may offer them again after Mar 7, once they apply for a new job." */
export function callMarketWords(todayYmd: string): string {
  return `Market’s call list reads them as Pursuing. It may offer them again after ${val('again', shortDay(callMarketLookAgainOn(todayYmd), todayYmd))}, once they apply for a new job.`
}

/** The one write on Market's list was refused: the call and its answers stand, and the reason is said. */
export function callMarketFailedWords(reason: string): string {
  return `Market’s call list could not be marked: ${reason}`
}

/** "2 answers could not be kept: 12 Tanner Row (the reason) · 4 Mill Street (the reason)." Null when all landed. */
export function callFailedWords(jobs: readonly ProfileJob[], failed: readonly CallFailure[]): string | null {
  if (failed.length === 0) return null
  const named = failed.map((f) => {
    const job = jobs.find((j) => j.id === f.jobId)
    return `${job ? jobShort(job) : 'a job'} (${f.reason})`
  })
  return `${failed.length} ${pluralNoun('answer', failed.length)} could not be kept: ${named.join(' · ')}. The call is logged, and ${failed.length === 1 ? 'that answer is' : 'those answers are'} still lit.`
}

/** The save's words when the call is logged and only failed answers are left: "Keep 1 answer". */
export function callRetryLabel(answered: number): string {
  return countedLabel('Keep', answered, 'answer')
}

/** The writes a save makes, each one of the app's own writers. The screen hands in the real ones. */
export type CallWriters = {
  /** The company's open lead on its deck: found, or made when there is none. */
  lead: () => Promise<{ prospectId: string; made: boolean }>
  /** The call's one line on the lead. */
  logCall: (prospectId: string) => Promise<void>
  /** The permit on the lead, and the job in Pursuing. */
  pursue: (jobId: string, prospectId: string) => Promise<void>
  /** The job closed: a plumber has it. */
  close: (jobId: string) => Promise<void>
  /** The job under Investigating, with a day to look again. */
  look: (jobId: string) => Promise<void>
  /** The name answered Pursuing on Market's call list, about this job and on this lead. */
  market: (jobId: string, prospectId: string) => Promise<void>
}

/**
 * One save: the lead, then the call's line, then an answer a job. A lead or a line that fails stops
 * the save before any job is touched, and its reason is thrown. A job that fails is named with its
 * reason and the rest go on. `loggedOn` is the lead of a call already logged: only the jobs are written.
 * Last, a call with a job open to us answers the name on Market's call list. That write failing undoes
 * nothing: its reason rides back in `marketFailed`.
 */
export async function runCall(steps: readonly CallStep[], writers: CallWriters, loggedOn: { prospectId: string } | null = null): Promise<CallOutcome> {
  let prospectId = loggedOn?.prospectId ?? null
  let made = false
  if (prospectId == null) {
    const lead = await writers.lead()
    prospectId = lead.prospectId
    made = lead.made
    await writers.logCall(prospectId)
  }
  const written: string[] = []
  const failed: CallFailure[] = []
  for (const step of steps) {
    if (step.act === 'none') continue
    try {
      if (step.act === 'pursue') await writers.pursue(step.jobId, prospectId)
      else if (step.act === 'close') await writers.close(step.jobId)
      else await writers.look(step.jobId)
      written.push(step.jobId)
    } catch (e) {
      failed.push({ jobId: step.jobId, reason: formatErrorMessage(e) })
    }
  }
  const market = callMarketJob(steps, failed)
  let marketFailed: string | null = null
  if (market != null) {
    try {
      await writers.market(market, prospectId)
    } catch (e) {
      marketFailed = formatErrorMessage(e)
    }
  }
  return { prospectId, made, written, failed, market: marketFailed == null ? market : null, marketFailed }
}
