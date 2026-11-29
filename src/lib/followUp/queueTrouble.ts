/**
 * What Follow up's panel draws when its read or a press went wrong (finding 333). A read that failed goes on
 * `OfflineRetryPanel`, over rows already drawn as well as over none: a lost signal and a request that was never sent
 * offer Retry there, and a refusal shows its reason with nothing to press. Before this the same failure over drawn
 * rows was a bare red line, so the sign-in lock's words ended *Try again* with no press. Over the device's kept queue
 * the stamp carries Retry, so the reason keeps its plain line and no panel draws. A refused press keeps its own line,
 * and the read's words are never said twice.
 */
import type { OfflineRecoveryLastError } from '../offlineRecoveryState'

/** Whose words the queue's `problem` holds: the last read's, or a refused press's. */
export type QueueProblemFrom = 'read' | 'press'

export interface QueueTroubleInput {
  /** The last read's failure with its class; null once a read lands. */
  readFailure: OfflineRecoveryLastError | null
  /** The last read's or press's problem, in words. */
  problem: string | null
  problemFrom: QueueProblemFrom | null
  /** The lanes on screen are the device's kept read, under its stamp. */
  held: boolean
}

export interface QueueTroubleLook {
  /** The read's failure, for `OfflineRetryPanel`. Null over a kept queue, whose stamp carries Retry. */
  panel: OfflineRecoveryLastError | null
  /** The plain red line's words: a refused press, or a failed read's reason over a kept queue. */
  line: string | null
  /** The panel itself reads again when the signal is back: a lost signal over a kept queue, where no retry panel draws to do it. */
  listens: boolean
}

export function queueTroubleLook(input: QueueTroubleInput): QueueTroubleLook {
  const { readFailure, problem, problemFrom, held } = input
  const panel = held ? null : readFailure
  const lostOverKept = held && readFailure?.kind === 'network'
  // Over a kept queue a lost signal needs no line of its own: the stamp and the strip say it.
  if (!problem || lostOverKept) return { panel, line: null, listens: lostOverKept }
  // The retry panel already says the read's failure.
  if (panel && problemFrom !== 'press') return { panel, line: null, listens: false }
  return { panel, line: problem, listens: false }
}
