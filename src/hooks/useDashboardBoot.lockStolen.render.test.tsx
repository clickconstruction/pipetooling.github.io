// @vitest-environment jsdom
/**
 * Finding 950: the Dashboard's boot read failed on the sign-in lock and drew the raw words, one red line.
 * The hook now sends the read again, and when every try fails it keeps the failure in plain words for the
 * retry panel. Retry reads the boot again. Every name is made up.
 */
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

type Answer = { data: unknown; error: unknown }
const boot = vi.hoisted(() => ({ reads: 0, answers: [] as Array<Answer[]> }))

const OK_USER: Answer = { data: { name: 'ZZ Test Learner' }, error: null }
const EMPTY: Answer = { data: [], error: null }
const LOCK: Answer = { data: null, error: { message: 'AbortError: Lock was stolen by another request', details: '', hint: '', code: '' } }
const REFUSED: Answer = { data: null, error: { message: 'permission denied for table users', details: '', hint: '', code: '42501' } }

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

vi.mock('../lib/dashboardBootQueries', async (importOriginal) => {
  const real = await importOriginal<typeof import('../lib/dashboardBootQueries')>()
  return {
    ...real,
    fetchDashboardPhase1: () => {
      boot.reads += 1
      return Promise.resolve(boot.answers.shift() ?? [OK_USER, EMPTY, EMPTY, EMPTY])
    },
    // No real waits in a test: the kernel's own test holds the waits.
    readPastStolenLock: (read: () => PromiseLike<ReadonlyArray<{ error: unknown }>>) => real.readPastStolenLock(read, [0, 0], () => Promise.resolve()),
  }
})

import { DASHBOARD_BOOT_FAILED_WORDS, useDashboardBoot } from './useDashboardBoot'

const LOCK_WORDS = 'The app was busy renewing your sign-in, so this did not load. Try again.'

describe('useDashboardBoot · the sign-in lock was stolen (finding 950)', () => {
  it('sends the read again and boots clean, with no failure', async () => {
    boot.reads = 0
    boot.answers = [[LOCK, EMPTY, EMPTY, EMPTY]]
    const { result } = renderHook(() => useDashboardBoot({ authUserId: 'u-zz-1' }))
    await waitFor(() => expect(result.current.userName).toBe('ZZ Test Learner'))
    expect(boot.reads).toBe(2)
    expect(result.current.bootFailure).toBeNull()
    expect(result.current.userError).toBeNull()
  })

  it('keeps the plain words and the never-sent mark when every try fails, and Retry reads again', async () => {
    boot.reads = 0
    boot.answers = [[LOCK, EMPTY, EMPTY, EMPTY], [LOCK, EMPTY, EMPTY, EMPTY], [LOCK, EMPTY, EMPTY, EMPTY]]
    const { result } = renderHook(() => useDashboardBoot({ authUserId: 'u-zz-2' }))
    await waitFor(() => expect(result.current.bootFailure).not.toBeNull())
    expect(boot.reads).toBe(3)
    expect(result.current.bootFailure).toEqual({ kind: 'unknown', message: LOCK_WORDS, neverSent: true })
    expect(result.current.userError).toBeNull()
    expect(result.current.userLoading).toBe(false)

    act(() => result.current.readBootAgain())
    await waitFor(() => expect(result.current.userName).toBe('ZZ Test Learner'))
    expect(boot.reads).toBe(4)
    expect(result.current.bootFailure).toBeNull()
  })

  it('says a refusal in words with its reason, once, with no second read', async () => {
    boot.reads = 0
    boot.answers = [[REFUSED, EMPTY, EMPTY, EMPTY]]
    const { result } = renderHook(() => useDashboardBoot({ authUserId: 'u-zz-3' }))
    await waitFor(() => expect(result.current.bootFailure).not.toBeNull())
    expect(boot.reads).toBe(1)
    expect(result.current.bootFailure?.neverSent).toBeUndefined()
    expect(result.current.bootFailure?.message).toContain(DASHBOARD_BOOT_FAILED_WORDS)
    expect(result.current.bootFailure?.message).not.toContain('permission denied for table')
  })
})
