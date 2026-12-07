// @vitest-environment jsdom
/**
 * The list of printed signing codes reads again by itself (finding 1015, punch list #458): when the page comes back
 * to the front and on a slow timer while it is in front, quietly. Every id here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { PRINT_CODES_READ_MS } from '../lib/contracts/printCode'
import type { PrintCodesRead } from '../lib/contracts/printCodeIo'

vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))

import { usePrintCodes } from './usePrintCodes'

const got = (made: number): PrintCodesRead => ({ rows: [{ id: 'c1', papers_made: made } as never], papers: new Map(), people: new Map(), developments: new Map() })
const world = { reads: 0, made: 0, fail: false }
const read = async (): Promise<PrintCodesRead> => {
  world.reads += 1
  if (world.fail) throw new Error('The codes did not read.')
  return got(world.made)
}
let visibility: DocumentVisibilityState = 'visible'
const show = async (next: DocumentVisibilityState) => {
  visibility = next
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}
const pass = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  Object.assign(world, { reads: 0, made: 0, fail: false })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('usePrintCodes', () => {
  it('reads once when the list shows, then again on a slow timer, and draws what the new read holds', async () => {
    const view = renderHook(() => usePrintCodes(true, read))
    await pass(0)
    expect(world.reads).toBe(1)
    expect(view.result.current.read?.rows[0]).toMatchObject({ papers_made: 0 })
    // A walk-up takes the paper on their own phone: nobody presses here.
    world.made = 1
    await pass(PRINT_CODES_READ_MS - 1)
    expect(world.reads).toBe(1)
    await pass(1)
    expect(world.reads).toBe(2)
    expect(view.result.current.read?.rows[0]).toMatchObject({ papers_made: 1 })
    await pass(PRINT_CODES_READ_MS)
    expect(world.reads).toBe(3)
  })

  it('reads nothing while the page is hidden, and reads at once when it comes back to the front', async () => {
    renderHook(() => usePrintCodes(true, read))
    await pass(0)
    await show('hidden')
    await pass(PRINT_CODES_READ_MS * 3)
    expect(world.reads).toBe(1)
    await show('visible')
    await pass(0)
    expect(world.reads).toBe(2)
  })

  it('keeps the list and says nothing when a quiet read fails, and says why when a pressed one does', async () => {
    const view = renderHook(() => usePrintCodes(true, read))
    await pass(0)
    world.fail = true
    await pass(PRINT_CODES_READ_MS)
    expect(world.reads).toBe(2)
    expect(view.result.current.failure).toBeNull()
    expect(view.result.current.read?.rows).toHaveLength(1)
    // Retry is a press: its failure is said, over the list that still stands.
    act(() => view.result.current.retry())
    await pass(0)
    expect(view.result.current.failure?.message).toContain('The codes did not read.')
    expect(view.result.current.read?.rows).toHaveLength(1)
    // The next quiet read that works clears it.
    world.fail = false
    await pass(PRINT_CODES_READ_MS)
    expect(view.result.current.failure).toBeNull()
  })

  it('says why when the first read fails, and reads nothing for a reader the list is not drawn for', async () => {
    world.fail = true
    const view = renderHook(() => usePrintCodes(true, read))
    await pass(0)
    expect(view.result.current.failure?.message).toContain('The codes did not read.')
    cleanup()
    world.reads = 0
    renderHook(() => usePrintCodes(false, read))
    await pass(PRINT_CODES_READ_MS * 2)
    expect(world.reads).toBe(0)
  })
})
