import { describe, expect, it } from 'vitest'
import { lienWindowReturnArmed, lienWindowReturnSaved, lienWindowReturnStep } from './lienWindowReturn'

describe('back to the Lien window after Edit Job (finding 873, call 1)', () => {
  const armed = lienWindowReturnArmed('job-1')

  it('opens the window again when Edit Job closes after a save, and only then', () => {
    // Not open yet: the door was pressed a moment ago.
    expect(lienWindowReturnStep(armed, false)).toEqual({ pending: armed, reopen: null })
    const open = lienWindowReturnStep(armed, true).pending
    expect(open).toEqual({ what: 'job-1', seenOpen: true, saved: false })
    // A row saved in place: Edit Job is still open, so nothing opens over it.
    const saved = lienWindowReturnSaved(open)
    expect(lienWindowReturnStep(saved, true)).toEqual({ pending: saved, reopen: null })
    expect(lienWindowReturnStep(saved, false)).toEqual({ pending: null, reopen: 'job-1' })
  })

  it('leaves the person on the page behind when Edit Job closes with nothing saved', () => {
    const open = lienWindowReturnStep(armed, true).pending
    expect(lienWindowReturnStep(open, false)).toEqual({ pending: null, reopen: null })
  })

  it('does nothing with no door pressed, and a save with no door pressed is no wait', () => {
    expect(lienWindowReturnStep(null, true)).toEqual({ pending: null, reopen: null })
    expect(lienWindowReturnStep(null, false)).toEqual({ pending: null, reopen: null })
    expect(lienWindowReturnSaved(null)).toBeNull()
  })

  it('a save heard before Edit Job is seen open still counts once it has opened and closed', () => {
    const early = lienWindowReturnSaved(armed)
    expect(lienWindowReturnStep(early, false).reopen).toBeNull()
    expect(lienWindowReturnStep(lienWindowReturnStep(early, true).pending, false).reopen).toBe('job-1')
  })
})
