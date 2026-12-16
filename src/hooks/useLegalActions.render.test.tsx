// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { notifyLegalActions, useLegalActions } from './useLegalActions'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../lib/supabase', () => ({ supabase: { rpc } }))
afterEach(() => { cleanup(); vi.useRealTimers(); rpc.mockReset() })

it('requests only counts, checks for changes while open and clears when access ends', async () => {
  vi.useFakeTimers()
  rpc.mockResolvedValue({ data: { count: 0 }, error: null })
  const hook = renderHook((id: string | undefined) => useLegalActions(id, true), { initialProps: 'office' as string | undefined })
  await act(async () => { await vi.advanceTimersByTimeAsync(0) })
  expect(rpc).toHaveBeenCalledWith('legal_action_feed', { p_summary: true })
  expect(hook.result.current.data?.count).toBe(0)
  rpc.mockResolvedValue({ data: { count: 2 }, error: null })
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
  expect(hook.result.current.data?.count).toBe(2)
  await act(async () => { notifyLegalActions() })
  expect(rpc).toHaveBeenCalledTimes(3)
  hook.rerender(undefined)
  expect(hook.result.current.data).toBeNull()
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
  expect(rpc).toHaveBeenCalledTimes(3)
})
