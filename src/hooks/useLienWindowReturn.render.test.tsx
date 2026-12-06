// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { LIEN_WINDOW_RETURN_LATE_SAVE_MS } from '../lib/jobs/lienWindowReturn'
import { useLienWindowReturn } from './useLienWindowReturn'

describe('useLienWindowReturn (finding 873, call 1)', () => {
  it('opens the Lien window again once Edit Job has closed after a save', () => {
    const reopen = vi.fn()
    const { result, rerender } = renderHook(({ open }: { open: boolean }) => useLienWindowReturn<string>(open, reopen), { initialProps: { open: false } })
    result.current.arm('job-1')
    rerender({ open: true })
    result.current.saved()
    // A row saved in place: Edit Job is still open.
    expect(reopen).not.toHaveBeenCalled()
    rerender({ open: false })
    expect(reopen).toHaveBeenCalledTimes(1)
    expect(reopen).toHaveBeenCalledWith('job-1')
    // The wait is over: a later open and close of Edit Job opens nothing.
    rerender({ open: true })
    rerender({ open: false })
    expect(reopen).toHaveBeenCalledTimes(1)
  })

  it('opens nothing when Edit Job closes with nothing saved, or when no door was pressed', () => {
    const reopen = vi.fn()
    const { result, rerender } = renderHook(({ open }: { open: boolean }) => useLienWindowReturn<string>(open, reopen), { initialProps: { open: false } })
    rerender({ open: true })
    result.current.saved()
    rerender({ open: false })
    result.current.arm('job-2')
    rerender({ open: true })
    rerender({ open: false })
    expect(reopen).not.toHaveBeenCalled()
  })

  it('opens the window when the save lands just after Edit Job closed, and not once the wait has run out (finding 977)', () => {
    vi.useFakeTimers()
    try {
      const reopen = vi.fn()
      const { result, rerender } = renderHook(({ open }: { open: boolean }) => useLienWindowReturn<string>(open, reopen), { initialProps: { open: false } })
      result.current.arm('job-1')
      rerender({ open: true })
      rerender({ open: false })
      expect(reopen).not.toHaveBeenCalled()
      vi.advanceTimersByTime(300)
      result.current.saved()
      expect(reopen).toHaveBeenCalledTimes(1)
      expect(reopen).toHaveBeenCalledWith('job-1')
      // A second word from the same save opens nothing more.
      result.current.saved()
      expect(reopen).toHaveBeenCalledTimes(1)

      result.current.arm('job-2')
      rerender({ open: true })
      rerender({ open: false })
      vi.advanceTimersByTime(LIEN_WINDOW_RETURN_LATE_SAVE_MS + 1)
      result.current.saved()
      expect(reopen).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
