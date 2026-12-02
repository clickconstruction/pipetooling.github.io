import { beforeEach, describe, expect, it, vi } from 'vitest'
import { holdUpdatePillForSigning, isUpdatePillHeldForSigning, resetUpdatePillSigningHoldForTests, subscribeUpdatePillSigningHold } from './updatePillSigningHold'
import { updatePillStands } from './phoneSheetOpen'

describe('the update pill waits while a paper is open to be signed (finding 836)', () => {
  beforeEach(() => resetUpdatePillSigningHoldForTests())

  it('holds from the page’s word until it lets go, and tells who listens both times', () => {
    const heard = vi.fn()
    const stop = subscribeUpdatePillSigningHold(heard)
    expect(isUpdatePillHeldForSigning()).toBe(false)
    const release = holdUpdatePillForSigning()
    expect(isUpdatePillHeldForSigning()).toBe(true)
    expect(heard).toHaveBeenCalledTimes(1)
    release()
    expect(isUpdatePillHeldForSigning()).toBe(false)
    expect(heard).toHaveBeenCalledTimes(2)
    stop()
  })

  it('a second let-go of the same hold lets go of nothing else', () => {
    const first = holdUpdatePillForSigning()
    const second = holdUpdatePillForSigning()
    first()
    first()
    expect(isUpdatePillHeldForSigning()).toBe(true)
    second()
    expect(isUpdatePillHeldForSigning()).toBe(false)
  })

  it('makes the pill wait, wherever it would have stood', () => {
    expect(updatePillStands({ sheetOpen: false, windowOpen: false, signing: true })).toBe('wait')
    expect(updatePillStands({ sheetOpen: true, windowOpen: false, signing: true })).toBe('wait')
    expect(updatePillStands({ sheetOpen: false, windowOpen: false, signing: false })).toBe('bottom')
    expect(updatePillStands({ sheetOpen: false, windowOpen: false })).toBe('bottom')
  })

  it('never takes away a pill the person is in the middle of answering', () => {
    expect(updatePillStands({ sheetOpen: false, windowOpen: false, signing: true, held: true })).toBe('bottom')
  })
})
