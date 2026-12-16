/** The Customers list's failed read (finding 958): plain words, and the mark that offers Retry for a stolen lock. */
import { describe, expect, it } from 'vitest'
import { CUSTOMERS_READ_FAILED_WORDS, customersReadFailure } from './customersReadFailure'
import { offlineRecoveryState } from '../offlineRecoveryState'

const LOCK = { message: 'AbortError: Lock was stolen by another request', details: '', hint: '', code: '' }
const LOCK_WORDS = 'The app was busy renewing your sign-in, so this did not load. Try again.'

describe('customersReadFailure', () => {
  it('says a stolen sign-in lock in plain words and marks it never sent', () => {
    expect(customersReadFailure(LOCK)).toEqual({ kind: 'unknown', message: LOCK_WORDS, neverSent: true })
  })

  it('gets a Retry on the panel for that failure, online, with the failure’s own words', () => {
    const state = offlineRecoveryState({ online: true, lastError: customersReadFailure(LOCK), attempts: 0, idempotent: true, reconnected: false })
    expect(state.showRetry).toBe(true)
    expect(state.message).toBe(LOCK_WORDS)
  })

  it('leads a refusal with the caller’s sentence, never the database’s raw words, and marks nothing', () => {
    const failure = customersReadFailure({ message: 'permission denied for table customers', details: '', hint: '', code: '42501' })
    expect(failure.message).toContain(CUSTOMERS_READ_FAILED_WORDS)
    expect(failure.message).not.toContain('permission denied for table')
    expect(failure.neverSent).toBeUndefined()
  })
})
