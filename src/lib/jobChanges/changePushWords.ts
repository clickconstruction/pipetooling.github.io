/**
 * The words of the push a change on a job sends (punch list #494, PR 1). The owner's answers of 2026-12-08: a push
 * says what the change does for the person reading it, never the record's number alone, and three changes push: a
 * change order the customer signed, an RFI that was answered, and a day of the reader's own that moved. A moved day
 * pushes only the people whose own days changed.
 *
 * What a change does for the reader is said from what the app holds, and nothing is guessed: the change order's own
 * words on the schedule (`impact_on_schedule`), the reader's next day on the job (`onTheJob.ts`), whether the question
 * was theirs, and their day before and after a move. A fact the app does not hold adds no sentence.
 *
 * One push per set of words and door, so the people who read the same thing get one call, as `notify-note-tag` does.
 * Pure, with no Deno call and no browser global: the sender in PR 2 reads the rows and hands the facts here.
 */
import { dayWord, isYmd, weekdayName } from './days'

/** The job a change is on. */
export interface ChangeJob {
  id: string
  /** The job's name as the Pipeline has it; *a job* stands in for none. */
  name: string | null
  /**
   * True when this is a GC project and the readers are its own people, on no job: `id` and `name` are the project's,
   * and every tap lands on the Dashboard, which holds the change with **I saw it**.
   */
  onProject?: boolean
}

/** One person the push goes to: a row of `onTheJob`'s list. */
export interface ChangeReader {
  userId: string
  role: string | null
  /** Their next day on the job from today on; null when there is none this week. */
  nextDay: string | null
}

/** A change order the customer signed. */
export interface ChangeOrderSignedFacts {
  kind: 'change_order_signed'
  /** The estimate's id. */
  changeId: string
  /** What is changing: the change order's title, or the first line of its description. */
  what: string
  /** The change order's own words on the schedule (`impact_on_schedule`); none, or a word that means none, adds nothing. */
  scheduleImpact?: string | null
  /**
   * Who made it stand: the customer's own signature, or the office recording the answer from a signed copy (the GC
   * desk's **Record their answer**). The customer when not given.
   */
  by?: 'customer' | 'office'
}

/** The sentence that says who made a change order stand. */
export const CHANGE_ORDER_SIGNED_BY: Record<'customer' | 'office', string> = {
  customer: 'Signed by the customer.',
  office: 'Accepted by the office.',
}

/** A question the architect or the office answered. */
export interface RfiAnsweredFacts {
  kind: 'rfi_answered'
  /** The RFI's id. */
  changeId: string
  number: number | null
  answer: string
  /** The person of ours who asked, when one did: the push says the question was theirs. */
  askedBy?: string | null
  /** The work the answer lets run, in the hold's own words; none adds nothing. */
  clears?: string | null
}

/** One person's day on the job before and after a move. A day they gained has no `was`, one they lost no `now`. */
export interface ReaderDayMove {
  userId: string
  was: string | null
  now: string | null
}

/** A block of the schedule that moved. Only the people in `moves` are pushed. */
export interface DayMovedFacts {
  kind: 'day_moved'
  /** The block's id, or its group's. */
  changeId: string
  moves: ReadonlyArray<ReaderDayMove>
}

export type JobChangeFacts = ChangeOrderSignedFacts | RfiAnsweredFacts | DayMovedFacts
export type JobChangeKind = JobChangeFacts['kind']

/** `notification_history.template_type` for each kind, which the Dashboard's While you were off line names. */
export const JOB_CHANGE_TEMPLATE: Record<JobChangeKind, 'job_change_order_signed' | 'job_rfi_answered' | 'job_day_moved'> = {
  change_order_signed: 'job_change_order_signed',
  rfi_answered: 'job_rfi_answered',
  day_moved: 'job_day_moved',
}

/** One push as `_shared/pushHoursSend.ts` takes it. */
export interface JobChangePush {
  userIds: string[]
  title: string
  body: string
  url: string
  tag: string
  templateType: (typeof JOB_CHANGE_TEMPLATE)[JobChangeKind]
}

const OFFICE_ROLES: readonly string[] = ['dev', 'master_technician', 'assistant', 'controller']

/**
 * Where the tap lands: the job's own window for the office, whose Pipeline opens it by link, and the Dashboard for
 * everyone else, where the Job Mode card holds the job's line. A subcontractor has no Pipeline to land on.
 */
export function changePushUrl(role: string | null, jobId: string): string {
  return role != null && OFFICE_ROLES.includes(role) ? `/jobs?jobDetail=${encodeURIComponent(jobId)}` : '/dashboard'
}

/** The words cut to fit a phone's notice, on a word where one is near. */
export function clipWords(text: string | null | undefined, max = 110): string {
  const t = (text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  const at = cut.lastIndexOf(' ')
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`
}

/** One sentence: the words with one full stop, whatever they ended with. Empty stays empty. */
function sentence(text: string): string {
  const t = text.trim().replace(/[.\s]+$/, '')
  if (!t) return ''
  return /[!?…]$/.test(t) ? t : `${t}.`
}

function upperFirst(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

function jobWords(job: ChangeJob): string {
  return (job.name ?? '').trim() || 'A job'
}

const NO_IMPACT = /^(none|no|n\/?a|nil|no (impact|change|delay|effect)|not applicable|0|0 (working |calendar )?days?|-+|—|tbd)\.?$/i

/** True when a change order's schedule words say something: not blank, and not a word that means none. */
export function saysScheduleImpact(text: string | null | undefined): boolean {
  const t = (text ?? '').replace(/\s+/g, ' ').trim()
  return t !== '' && !NO_IMPACT.test(t)
}

/** *You are on this job Friday.* from the reader's next day; empty when they have none this week. */
export function readerDaySentence(nextDay: string | null, todayYmd: string): string {
  const word = dayWord(nextDay, todayYmd)
  return word ? `You are on this job ${word}.` : ''
}

/**
 * What a move does to the reader's own day, in one sentence. A day that moved names both, a gained day names the new
 * one and a lost day the old one. Null when nothing changed for them, and then they get no push.
 */
export function dayMoveSentence(move: Pick<ReaderDayMove, 'was' | 'now'>, todayYmd: string): string | null {
  const was = isYmd(move.was) ? move.was : null
  const now = isYmd(move.now) ? move.now : null
  if (was && now) {
    if (was === now) return null
    // The day as the reader knew it is named by its weekday, the day it became as a person says it from today.
    return `Your ${weekdayName(was)} is now ${dayWord(now, todayYmd)}.`
  }
  if (now) return `You are now on this job ${dayWord(now, todayYmd)}.`
  if (was) return `You are off this job ${dayWord(was, todayYmd)}.`
  return null
}

/** The title and the body one reader gets; null when the change does nothing for them and they are not pushed. */
export function changeWordsFor(facts: JobChangeFacts, job: ChangeJob, reader: ChangeReader, todayYmd: string): { title: string; body: string } | null {
  const name = jobWords(job)
  if (facts.kind === 'change_order_signed') {
    const what = sentence(upperFirst(clipWords(facts.what))) || (facts.by === 'office' ? 'The office accepted a change order.' : 'The customer signed a change order.')
    const parts = [what, facts.what.trim() ? CHANGE_ORDER_SIGNED_BY[facts.by ?? 'customer'] : '']
    if (saysScheduleImpact(facts.scheduleImpact)) parts.push(sentence(`Schedule: ${clipWords(facts.scheduleImpact, 60)}`))
    parts.push(readerDaySentence(reader.nextDay, todayYmd))
    return { title: `${name} · the work changed`, body: parts.filter(Boolean).join(' ') }
  }
  if (facts.kind === 'rfi_answered') {
    const mine = Boolean(facts.askedBy) && facts.askedBy === reader.userId
    const label = facts.number != null ? `RFI-${String(facts.number).padStart(3, '0')}` : 'The answer'
    const answer = sentence(clipWords(facts.answer)) || 'It is answered.'
    const clears = clipWords(facts.clears, 60)
    const parts = [`${label}: ${answer}`, clears ? sentence(`${upperFirst(clears)} is clear to run`) : '']
    return { title: `${name} · ${mine ? 'your question is answered' : 'a question is answered'}`, body: parts.filter(Boolean).join(' ') }
  }
  const move = facts.moves.find((m) => m.userId === reader.userId)
  const body = move ? dayMoveSentence(move, todayYmd) : null
  return body ? { title: `${name} · your day moved`, body } : null
}

/**
 * The pushes one change sends: the people who read the same words at the same door share one. Nobody is pushed twice,
 * and a reader the change does nothing for is left out.
 */
export function changePushes(facts: JobChangeFacts, job: ChangeJob, readers: ReadonlyArray<ChangeReader>, todayYmd: string): JobChangePush[] {
  const out = new Map<string, JobChangePush>()
  const seen = new Set<string>()
  for (const reader of readers) {
    if (!reader.userId || seen.has(reader.userId)) continue
    seen.add(reader.userId)
    const words = changeWordsFor(facts, job, reader, todayYmd)
    if (!words) continue
    const url = job.onProject ? '/dashboard' : changePushUrl(reader.role, job.id)
    const key = JSON.stringify([words.title, words.body, url])
    const push = out.get(key)
    if (push) push.userIds.push(reader.userId)
    else out.set(key, { userIds: [reader.userId], title: words.title, body: words.body, url, tag: `job-change-${facts.changeId}`, templateType: JOB_CHANGE_TEMPLATE[facts.kind] })
  }
  return [...out.values()]
}

/** Everyone the pushes of one change go to, in order, for the count the office reads. */
export function changePushUserIds(pushes: ReadonlyArray<Pick<JobChangePush, 'userIds'>>): string[] {
  return pushes.flatMap((p) => p.userIds)
}
