// @vitest-environment jsdom
/** The pay report's window (punch list #516): a phone's Print starts once the report is drawn, and only once. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PayStubViewModal } from './PayStubViewModal'
import { stubPhoneWidth } from '../../test/phoneWidth'

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const TITLE = 'Pay report — Ada Example'
function draw(printOnOpen: boolean) {
  render(<PayStubViewModal title={TITLE} html="<p>Invented</p>" zIndex={1100} printOnOpen={printOnOpen} onClose={() => {}} />)
  const frame = screen.getByTitle(TITLE) as HTMLIFrameElement
  const print = vi.fn()
  Object.defineProperty(frame, 'contentWindow', { configurable: true, value: { focus: () => {}, print } })
  return { frame, print }
}

describe('PayStubViewModal', () => {
  it('prints once when it was opened by Print, and again by its own press', () => {
    const { frame, print } = draw(true)
    fireEvent.load(frame)
    fireEvent.load(frame)
    expect(print).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalledTimes(2)
  })
  it('prints nothing when it was opened by View', () => {
    const { frame, print } = draw(false)
    fireEvent.load(frame)
    expect(print).not.toHaveBeenCalled()
  })
  it('gives a phone presses a thumb tall', () => {
    stubPhoneWidth(true)
    draw(false)
    expect(screen.getByRole('button', { name: 'Print' }).style.minHeight).toBe('44px')
    expect(screen.getByRole('button', { name: 'Close' }).style.minHeight).toBe('44px')
  })
})
