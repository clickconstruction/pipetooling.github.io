// @vitest-environment jsdom
/**
 * The read behind the Needs you line for a signing code that ended (punch list #458, step 7b): once, only when the
 * line is on, quiet when it fails. Every name here is made up.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))

import { useCodeNeedsYou } from './useCodeNeedsYou'

const ended = new Date(Date.now() - 60 * 60_000).toISOString()
const CODES = [{ id: 'c1', ends_at: ended, ended_at: ended, site_address: '118 Old Quarry Trl, Sampleton, TX' }]
const PAPERS = [{ signing_code_id: 'c1', status: 'sent', signer_consented_at: null }]

describe('useCodeNeedsYou', () => {
  it('reads the viewer’s codes once and words the line', async () => {
    const read = vi.fn(async () => ({ codes: CODES, papers: PAPERS }))
    const { result, rerender } = renderHook(() => useCodeNeedsYou(true, 'leader-1', read))
    await waitFor(() => expect(result.current).toEqual({ title: '1 person has not signed off your signing code', detail: 'The code was for 118 Old Quarry Trl, Sampleton, TX. Each keeps a signing link of their own for 14 days.', figure: '1' }))
    rerender()
    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith('leader-1', expect.any(Number))
  })

  it('reads nothing while the line is off or nobody is signed in', async () => {
    const read = vi.fn(async () => ({ codes: CODES, papers: PAPERS }))
    expect(renderHook(() => useCodeNeedsYou(false, 'leader-1', read)).result.current).toBeNull()
    expect(renderHook(() => useCodeNeedsYou(true, null, read)).result.current).toBeNull()
    await new Promise((r) => setTimeout(r, 10))
    expect(read).not.toHaveBeenCalled()
  })

  it('says nothing when no code has a line, and when the read fails', async () => {
    const none = renderHook(() => useCodeNeedsYou(true, 'leader-1', async () => ({ codes: CODES, papers: [] })))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const down = renderHook(() =>
      useCodeNeedsYou(true, 'leader-1', async () => {
        throw new Error('offline')
      }),
    )
    await waitFor(() => expect(warn).toHaveBeenCalled())
    expect(none.result.current).toBeNull()
    expect(down.result.current).toBeNull()
    warn.mockRestore()
  })
})
