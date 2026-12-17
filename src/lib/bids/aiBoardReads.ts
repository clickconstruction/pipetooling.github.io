/**
 * What AI mode could not read (punch list #517, finding 3). The board's first group is drawn from three reads
 * beside the bids: the robot's questions, the robot's work and Astra's work. Each step's check comes from a
 * fourth. A read that failed used to look like an answer, so a refused read of the questions said *0 need
 * attention*. Each hook now hands back where its read stands, and this kernel says what the board may print.
 */
import type { OfflineRecoveryLastError } from '../offlineRecoveryState'
import type { AiFilter } from './aiBoard'

/** Where a read stands: no answer yet, answered, or the failure to draw. A re-read keeps the last of these until it lands. */
export type ReadState = 'reading' | 'read' | OfflineRecoveryLastError

/** The reads that decide which bids need a person, then the one behind the checks. In the order a line names them. */
export const aiReadNames = ['questions', 'work', 'astra', 'progress'] as const
export type AiReadName = (typeof aiReadNames)[number]
export type AiReads = Readonly<Record<AiReadName, ReadState>>

export function readFailure(state: ReadState): OfflineRecoveryLastError | null {
  return typeof state === 'string' ? null : state
}

/** Several reads that answer one thing: the first failure, else still reading, else read. */
export function joinReadStates(...states: ReadState[]): ReadState {
  return (
    states.find((s) => readFailure(s)) ??
    (states.includes('reading') ? 'reading' : 'read')
  )
}

/** May the board print how many bids need a person? The steps' checks do not decide that. */
export function needsCountState({ questions, work, astra }: AiReads): 'known' | 'reading' | 'unread' {
  const joined = joinReadStates(questions, work, astra)
  return joined === 'read' ? 'known' : joined === 'reading' ? 'reading' : 'unread'
}

/** May a filter print its count? Needs you waits on three reads and Robot working on two. The rest are on the bid itself. */
export function filterCountKnown(filter: AiFilter, reads: AiReads): boolean {
  if (filter === 'needs') return needsCountState(reads) === 'known'
  if (filter === 'working') return joinReadStates(reads.work, reads.astra) === 'read'
  return true
}

const subjects: Record<AiReadName, string> = {
  questions: 'the robot’s questions',
  work: 'the robot’s work',
  astra: 'Astra’s work',
  progress: 'the steps on file',
}
export const NEEDS_MAY_BE_MISSING = 'Some bids that need you may be missing here.'
export const STEPS_ARE_UNKNOWN = 'Each step that was not read says Unknown.'
/** The panel's words for a lost signal. The board's own line has already named what was not read. */
export const AI_READ_OFFLINE_MESSAGE = 'The connection was lost. The board reads this again when the signal is back.'

export type AiFailedLine = {
  key: string
  reads: AiReadName[]
  /** *The robot’s questions and Astra’s work could not be read.* */
  words: string
  /** What that means for the list under it. */
  effect: string
  failure: OfflineRecoveryLastError
  /** Every failure the line stands for, so a Retry is over only when each of its reads has answered. */
  failures: OfflineRecoveryLastError[]
}

/** One line for each distinct reason. A lost signal is one reason whatever its words, so it makes one line with one Retry. */
export function aiFailedLines(reads: AiReads): AiFailedLine[] {
  const byReason = new Map<string, { reads: AiReadName[]; failures: OfflineRecoveryLastError[] }>()
  for (const name of aiReadNames) {
    const failure = readFailure(reads[name])
    if (!failure) continue
    const key = failure.kind === 'network' ? 'network' : `${failure.kind}\n${failure.message}`
    const line = byReason.get(key) ?? { reads: [], failures: [] }
    line.reads.push(name)
    line.failures.push(failure)
    byReason.set(key, line)
  }
  return [...byReason].map(([key, line]) => {
    const named = line.reads.map((r) => subjects[r])
    const list = named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : named[0]!
    return {
      key,
      ...line,
      words: `${list[0]!.toUpperCase()}${list.slice(1)} could not be read.`,
      effect: [
        line.reads.some((r) => r !== 'progress') && NEEDS_MAY_BE_MISSING,
        line.reads.includes('progress') && STEPS_ARE_UNKNOWN,
      ]
        .filter(Boolean)
        .join(' '),
      failure: line.failures[0]!,
    }
  })
}
