// @vitest-environment jsdom
/**
 * `usePeopleAccess` when the role read fails (finding 582). The read goes through the retry wrapper, and a read that
 * still fails is kept as a failure with its kind and its reason, never taken for *no role*. `retryAccess` reads again,
 * and the flags land when it answers. A person with no row is an answer. Made-up ids.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'

const reads = vi.hoisted(() => ({ run: vi.fn<(name: string) => Promise<unknown>>() }))

vi.mock('../lib/supabase', () => ({ supabase: {} }))
vi.mock('../utils/errorHandling', async (original) => ({
  ...(await original<typeof import('../utils/errorHandling')>()),
  // The wrapper's own retries are its own tests'. Here it answers or throws, as it does once its tries are spent.
  withSupabaseRetry: (_op: unknown, name: string) => reads.run(name),
}))

import { usePeopleAccess } from './usePeopleAccess'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const answer = (role: string | null) => (name: string) => Promise.resolve(name === 'read role' ? (role ? { role } : null) : [])

describe('usePeopleAccess · the role read (finding 582)', () => {
  it('a dev’s role lands with no failure', async () => {
    reads.run.mockImplementation(answer('dev'))
    const { result } = renderHook(() => usePeopleAccess('u-dev'))
    expect(result.current.accessResolved).toBe(false)
    await waitFor(() => expect(result.current.accessResolved).toBe(true))
    expect(result.current.isDev).toBe(true)
    expect(result.current.accessFailure).toBeNull()
  })

  it('a read that fails is a failure with its kind, never no role, and Retry reads again', async () => {
    reads.run.mockImplementation((name: string) => (name === 'read role' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve([])))
    const { result } = renderHook(() => usePeopleAccess('u-dev'))
    await waitFor(() => expect(result.current.accessFailure).not.toBeNull())
    expect(result.current.accessFailure?.kind).toBe('network')
    expect(result.current.accessFailure?.message ?? '').not.toBe('')
    // As before the read retried, a caller that only waits on `accessResolved` stops waiting.
    expect(result.current.accessResolved).toBe(true)
    expect(result.current.isDev).toBe(false)

    reads.run.mockImplementation(answer('dev'))
    act(() => result.current.retryAccess())
    // While it reads again there is no failure and nothing is resolved.
    expect(result.current.accessFailure).toBeNull()
    expect(result.current.accessResolved).toBe(false)
    await waitFor(() => expect(result.current.accessResolved).toBe(true))
    expect(result.current.isDev).toBe(true)
    expect(result.current.accessFailure).toBeNull()
  })

  it('a failed read of the pay-approved list is a failure too', async () => {
    reads.run.mockImplementation((name: string) => (name === 'read role' ? Promise.resolve({ role: 'master_technician' }) : Promise.reject(new TypeError('Failed to fetch'))))
    const { result } = renderHook(() => usePeopleAccess('u-master'))
    await waitFor(() => expect(result.current.accessFailure).not.toBeNull())
    expect(result.current.canAccessPay).toBe(false)
  })

  it('a person with no row is an answer: resolved, no flag, no failure', async () => {
    reads.run.mockImplementation(answer(null))
    const { result } = renderHook(() => usePeopleAccess('u-none'))
    await waitFor(() => expect(result.current.accessResolved).toBe(true))
    expect(result.current.accessFailure).toBeNull()
    expect(result.current.isDev).toBe(false)
    expect(result.current.canAccessContracts).toBe(false)
  })
})
