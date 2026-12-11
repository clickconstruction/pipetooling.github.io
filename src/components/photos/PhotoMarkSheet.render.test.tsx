// @vitest-environment jsdom
/**
 * Show where (punch list #497, PR 1): the screen a finger draws on a photo. A touch draws, Add a word puts one word
 * on the photo, Undo takes back the last thing put down, Skip keeps nothing, and Keep it hands back the photo with the
 * drawing over it. The photo as taken is only read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PhotoMarkSheet, type PhotoMarkIo } from './PhotoMarkSheet'
import { MARK_WORDS, NO_MARKS, withMarkLine, type MarkDrawing } from '../../lib/photos/photoMarks'

const flattened: MarkDrawing[] = []
let flattenFails = false
const io: PhotoMarkIo = {
  blobOf: async () => new Blob(['photo'], { type: 'image/jpeg' }),
  flatten: async (_photo, drawing) => {
    if (flattenFails) throw new Error('The marked copy is over 2 MB.')
    flattened.push(drawing)
    return { blob: new Blob(['copy'], { type: 'image/jpeg' }), width: 1600, height: 1200 }
  },
}

function open(over: Partial<Parameters<typeof PhotoMarkSheet>[0]> = {}) {
  const onKeep = vi.fn()
  const onSkip = vi.fn()
  render(<PhotoMarkSheet photoUrl="blob:photo" jobLabel="ZZ Test job · 12 Made Up Ln" onKeep={onKeep} onSkip={onSkip} io={io} {...over} />)
  return { onKeep, onSkip }
}

const press = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const layer = () => document.querySelector('[data-mark-layer]') as HTMLCanvasElement
/** One touch of the finger on the photo. */
function touch() {
  fireEvent.pointerDown(layer(), { pointerId: 1, clientX: 40, clientY: 40 })
  fireEvent.pointerUp(layer(), { pointerId: 1, clientX: 40, clientY: 40 })
}

describe('PhotoMarkSheet', () => {
  beforeEach(() => {
    flattened.length = 0
    flattenFails = false
    // jsdom has no canvas: the layer paints onto nothing, and the kernel's own test holds the painting.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('opens on the photo with the job, the hint and its three presses, and nothing to keep yet', () => {
    open()
    expect(screen.getByText(MARK_WORDS.title)).toBeTruthy()
    expect(screen.getByText('ZZ Test job · 12 Made Up Ln')).toBeTruthy()
    expect(screen.getByText(MARK_WORDS.hint)).toBeTruthy()
    expect(press(MARK_WORDS.addWord).disabled).toBe(false)
    expect(press(MARK_WORDS.skip).disabled).toBe(false)
    expect(press(MARK_WORDS.undo).disabled).toBe(true)
    expect(press(MARK_WORDS.keep).disabled).toBe(true)
  })

  it('draws on a touch with no tool picked, and Undo takes it back', () => {
    open()
    touch()
    expect(press(MARK_WORDS.keep).disabled).toBe(false)
    expect(press(MARK_WORDS.undo).disabled).toBe(false)
    fireEvent.click(press(MARK_WORDS.undo))
    expect(press(MARK_WORDS.keep).disabled).toBe(true)
    expect(press(MARK_WORDS.undo).disabled).toBe(true)
  })

  it('puts one word on the photo, and the press then changes it', () => {
    open()
    fireEvent.click(press(MARK_WORDS.addWord))
    const box = document.querySelector('[data-mark-word]') as HTMLInputElement
    fireEvent.change(box, { target: { value: 'this tee' } })
    fireEvent.click(press(MARK_WORDS.wordPut))
    expect(press(MARK_WORDS.changeWord)).toBeTruthy()
    expect(press(MARK_WORDS.keep).disabled).toBe(false)
    fireEvent.click(press(MARK_WORDS.changeWord))
    expect((document.querySelector('[data-mark-word]') as HTMLInputElement).value).toBe('this tee')
    fireEvent.click(press(MARK_WORDS.wordCancel))
    expect(press(MARK_WORDS.changeWord)).toBeTruthy()
  })

  it('keeps the photo with the drawing over it, and hands the copy back', async () => {
    const { onKeep, onSkip } = open()
    touch()
    fireEvent.click(press(MARK_WORDS.addWord))
    fireEvent.change(document.querySelector('[data-mark-word]') as HTMLInputElement, { target: { value: 'leak' } })
    fireEvent.click(press(MARK_WORDS.wordPut))
    fireEvent.click(press(MARK_WORDS.keep))
    await waitFor(() => expect(onKeep).toHaveBeenCalledTimes(1))
    expect(onKeep.mock.calls[0]?.[0]).toMatchObject({ width: 1600, height: 1200 })
    expect(flattened[0]?.lines).toHaveLength(1)
    expect(flattened[0]?.word?.text).toBe('leak')
    expect(flattened[0]?.order).toEqual(['line', 'word'])
    expect(onSkip).not.toHaveBeenCalled()
  })

  it('keeps nothing on Skip', () => {
    const { onKeep, onSkip } = open({ initial: withMarkLine(NO_MARKS, [{ x: 0.2, y: 0.2 }]) })
    fireEvent.click(press(MARK_WORDS.skip))
    expect(onSkip).toHaveBeenCalledTimes(1)
    expect(onKeep).not.toHaveBeenCalled()
    expect(flattened).toHaveLength(0)
  })

  it('says why a copy did not draw, and stays up with the drawing', async () => {
    flattenFails = true
    const { onKeep } = open({ initial: withMarkLine(NO_MARKS, [{ x: 0.2, y: 0.2 }]) })
    fireEvent.click(press(MARK_WORDS.keep))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('The marked copy is over 2 MB.'))
    expect(onKeep).not.toHaveBeenCalled()
    expect(press(MARK_WORDS.keep).disabled).toBe(false)
  })
})
