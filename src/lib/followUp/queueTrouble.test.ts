/**
 * What Follow up's panel draws when its read or a press went wrong (`queueTrouble.ts`): a failed read on the retry
 * panel unless a kept queue is up, a refused press on its own line, and never the same words twice.
 */
import { describe, expect, it } from 'vitest'
import type { OfflineRecoveryLastError } from '../offlineRecoveryState'
import { AUTH_LOCK_ERROR_MESSAGE } from '../../utils/errorHandling'
import { QUEUE_READ_OFFLINE_WORDS } from './queue'
import { queueTroubleLook } from './queueTrouble'

const LOCK: OfflineRecoveryLastError = { kind: 'unknown', message: AUTH_LOCK_ERROR_MESSAGE, neverSent: true }
const LOST: OfflineRecoveryLastError = { kind: 'network', message: 'No connection.' }
const TIMED_OUT: OfflineRecoveryLastError = { kind: 'server', message: 'canceling statement due to statement timeout' }

describe('queueTroubleLook', () => {
  it('draws nothing when nothing went wrong', () => {
    expect(queueTroubleLook({ readFailure: null, problem: null, problemFrom: null, held: false })).toEqual({ panel: null, line: null, listens: false })
  })

  it('a failed read with no kept queue up goes on the retry panel, once, whatever its class', () => {
    for (const failure of [LOCK, LOST, TIMED_OUT]) {
      const problem = failure === LOST ? QUEUE_READ_OFFLINE_WORDS : failure.message
      expect(queueTroubleLook({ readFailure: failure, problem, problemFrom: 'read', held: false })).toEqual({ panel: failure, line: null, listens: false })
    }
  })

  it('over a kept queue the stamp carries Retry: the reason keeps its line and no panel draws', () => {
    expect(queueTroubleLook({ readFailure: LOCK, problem: LOCK.message, problemFrom: 'read', held: true })).toEqual({ panel: null, line: LOCK.message, listens: false })
    expect(queueTroubleLook({ readFailure: TIMED_OUT, problem: TIMED_OUT.message, problemFrom: 'read', held: true })).toEqual({ panel: null, line: TIMED_OUT.message, listens: false })
  })

  it('a lost signal over a kept queue needs no line, and the panel listens for the signal itself', () => {
    expect(queueTroubleLook({ readFailure: LOST, problem: QUEUE_READ_OFFLINE_WORDS, problemFrom: 'read', held: true })).toEqual({ panel: null, line: null, listens: true })
  })

  it('a refused press keeps its own line, beside the read’s failure when both stand', () => {
    expect(queueTroubleLook({ readFailure: null, problem: 'That conversation is not there.', problemFrom: 'press', held: false })).toEqual({ panel: null, line: 'That conversation is not there.', listens: false })
    expect(queueTroubleLook({ readFailure: LOCK, problem: 'That conversation is not there.', problemFrom: 'press', held: false })).toEqual({ panel: LOCK, line: 'That conversation is not there.', listens: false })
  })
})
