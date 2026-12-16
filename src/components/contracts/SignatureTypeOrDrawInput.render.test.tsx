// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef, useState, type RefObject } from 'react'
import {
  SIGNATURE_INK_COLOR,
  SIGNATURE_PAPER_COLOR,
  SignatureTypeOrDrawInput,
  type SignatureMode,
  type SignatureTypeOrDrawHandle,
} from './SignatureTypeOrDrawInput'

const padState = { empty: true, drawn: [] as unknown[], redrawn: [] as unknown[][], cleared: 0 }
const padOptions: Array<Record<string, unknown>> = []
vi.mock('signature_pad', () => ({
  default: class {
    constructor(_canvas: unknown, options: Record<string, unknown>) {
      padOptions.push(options)
    }
    off() {}
    clear() {
      padState.empty = true
      padState.cleared += 1
    }
    toData() {
      return padState.drawn
    }
    fromData(groups: unknown[]) {
      padState.redrawn.push(groups)
    }
    isEmpty() {
      return padState.empty
    }
    toDataURL() {
      return 'data:image/png;base64,MOCK'
    }
  },
}))

function Harness({ handle, name = 'Dana Ruiz' }: { handle: RefObject<SignatureTypeOrDrawHandle>; name?: string }) {
  const [mode, setMode] = useState<SignatureMode>('type')
  return <SignatureTypeOrDrawInput ref={handle} mode={mode} onModeChange={setMode} printedName={name} align="left" />
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  // `aBox` puts these on the canvas's own prototype; taking them off leaves the element's own (always 0 in jsdom).
  delete (HTMLCanvasElement.prototype as unknown as Record<string, unknown>).clientWidth
  delete (HTMLCanvasElement.prototype as unknown as Record<string, unknown>).clientHeight
  padState.drawn = []
  padState.redrawn = []
  padState.cleared = 0
})

/** A canvas laid out as a phone lays it out: jsdom lays nothing out, so the box's size is given by hand. */
function aBox(width: number, height: number) {
  const box = { width, height }
  Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', { configurable: true, get: () => box.width })
  Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', { configurable: true, get: () => box.height })
  const scales: Array<[number, number]> = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ scale: (x: number, y: number) => scales.push([x, y]) })) as never)
  return { box, scales }
}

describe('the pad’s picture is the size of its box (finding 681)', () => {
  it('on a phone the picture is as wide as the box it is drawn in, scaled for a sharp screen', () => {
    const { scales } = aBox(283, 158)
    vi.stubGlobal('devicePixelRatio', 2)
    render(<Harness handle={createRef<SignatureTypeOrDrawHandle>()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    const canvas = screen.getByLabelText('Signature drawing area') as HTMLCanvasElement
    // 400 wide in a 283 box is the fault: ink at 0.71 of the finger's distance.
    expect([canvas.width, canvas.height]).toEqual([566, 316])
    expect(scales).toEqual([[2, 2]])
  })

  it('a box not laid out keeps the 400 by 160 the pad always had, with no scale', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    render(<Harness handle={createRef<SignatureTypeOrDrawHandle>()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    const canvas = screen.getByLabelText('Signature drawing area') as HTMLCanvasElement
    expect([canvas.width, canvas.height]).toEqual([400, 160])
    expect(getContext).not.toHaveBeenCalled()
  })

  it('when the box changes, the picture follows it and what was drawn is drawn again', () => {
    const { box, scales } = aBox(283, 158)
    vi.stubGlobal('devicePixelRatio', 2)
    const watchers: Array<() => void> = []
    const stopped: number[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          watchers.push(cb)
        }
        observe() {}
        disconnect() {
          stopped.push(1)
        }
      },
    )
    const { unmount } = render(<Harness handle={createRef<SignatureTypeOrDrawHandle>()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    const canvas = screen.getByLabelText('Signature drawing area') as HTMLCanvasElement
    expect(watchers).toHaveLength(1)

    // The same box: nothing is touched, so a stroke under way is never wiped.
    watchers[0]!()
    expect(padState.redrawn).toEqual([])
    expect(padState.cleared).toBe(0)

    // The phone is turned on its side with a stroke on the pad.
    padState.drawn = [{ points: [{ x: 10, y: 20 }] }]
    box.width = 398
    watchers[0]!()
    expect([canvas.width, canvas.height]).toEqual([796, 316])
    expect(scales).toEqual([[2, 2], [2, 2]])
    expect(padState.redrawn).toEqual([[{ points: [{ x: 10, y: 20 }] }]])

    // Turned back with nothing drawn: the paper is painted again, and nothing is redrawn.
    padState.drawn = []
    box.width = 283
    watchers[0]!()
    expect(canvas.width).toBe(566)
    expect(padState.cleared).toBe(1)
    expect(padState.redrawn).toHaveLength(1)

    unmount()
    expect(stopped).toHaveLength(1)
  })

  it('each place that draws this pad makes no pad of its own, so the one mend reaches all three', () => {
    // A paper's signing page, the Bid Room and a checklist's signature sheet. A place that sized a canvas itself
    // would keep its own fault: an estimate's approval and a report form's field still do (findings 682 and 699).
    for (const file of ['src/components/contracts/ContractAcceptSignatureForm.tsx', 'src/pages/BidRoom.tsx', 'src/components/stageChecklists/ChecklistSignatureSheet.tsx']) {
      const src = readFileSync(file, 'utf8')
      expect(src, file).toContain('<SignatureTypeOrDrawInput')
      expect(src, file).not.toContain('new SignaturePad')
      expect(src, file).not.toContain('<canvas')
    }
  })

  it('Clear signature stands a thumb tall (finding 683)', () => {
    render(<Harness handle={createRef<SignatureTypeOrDrawHandle>()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    expect(screen.getByRole('button', { name: 'Clear signature' }).style.minHeight).toBe('44px')
  })
})

describe('SignatureTypeOrDrawInput (v2.3159)', () => {
  it('starts in Type with the cursive preview and no canvas; Draw swaps in the pad and a Clear button', () => {
    const handle = createRef<SignatureTypeOrDrawHandle>()
    render(<Harness handle={handle} />)
    expect(screen.getByRole('group', { name: 'Sign by typing or drawing' })).toBeTruthy()
    expect(screen.queryByLabelText('Signature drawing area')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear signature' })).toBeNull()
    expect(handle.current?.toDataURL()).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    expect(screen.getByLabelText('Signature drawing area')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Clear signature' })).toBeTruthy()
    expect(screen.getByText('Sign below (use your finger or mouse)')).toBeTruthy()
  })

  it('reports an empty pad as empty, hands back the PNG once something is drawn, and Clear empties it again', () => {
    const handle = createRef<SignatureTypeOrDrawHandle>()
    render(<Harness handle={handle} />)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    padState.empty = true
    expect(handle.current?.isEmpty()).toBe(true)
    expect(handle.current?.toDataURL()).toBeNull()

    padState.empty = false
    expect(handle.current?.isEmpty()).toBe(false)
    expect(handle.current?.toDataURL()).toBe('data:image/png;base64,MOCK')

    fireEvent.click(screen.getByRole('button', { name: 'Clear signature' }))
    expect(handle.current?.isEmpty()).toBe(true)
  })

  it('gives the pad real paper-and-ink colors a canvas can paint — never CSS variables (v2.3164)', () => {
    const handle = createRef<SignatureTypeOrDrawHandle>()
    render(<Harness handle={handle} />)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    const opts = padOptions[padOptions.length - 1]!
    expect(opts.backgroundColor).toBe(SIGNATURE_PAPER_COLOR)
    expect(opts.penColor).toBe(SIGNATURE_INK_COLOR)
    for (const v of [opts.backgroundColor, opts.penColor]) expect(String(v)).not.toMatch(/var\(/)
    const canvas = screen.getByLabelText('Signature drawing area') as HTMLCanvasElement
    expect(canvas.style.background).toBe(SIGNATURE_PAPER_COLOR)
  })

  it('switching back to Type never yields a PNG, even with ink on the pad', () => {
    const handle = createRef<SignatureTypeOrDrawHandle>()
    render(<Harness handle={handle} />)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    padState.empty = false
    expect(handle.current?.toDataURL()).toBe('data:image/png;base64,MOCK')
    fireEvent.click(screen.getByRole('button', { name: 'Type' }))
    expect(handle.current?.toDataURL()).toBeNull()
    expect(screen.queryByLabelText('Signature drawing area')).toBeNull()
  })
})
