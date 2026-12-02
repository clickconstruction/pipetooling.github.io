// @vitest-environment jsdom
/**
 * Render smoke for `SigningLinkCode` (punch list #471, step 2): the code a signing code's short address draws, and
 * the code every long address still draws. The squares are counted off the drawing itself.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { PAY_QR_QUIET_MODULES } from '../../lib/billing/payQr'
import { SigningLinkCode } from './SigningLinkCode'

/** Squares a side, without the quiet edge: the drawing's own grid less the edge on both sides. */
function squares(container: HTMLElement): number {
  const box = container.querySelector('svg')?.getAttribute('viewBox') ?? ''
  return Number(box.split(' ')[2]) - 2 * PAY_QR_QUIET_MODULES
}

afterEach(cleanup)

describe('SigningLinkCode', () => {
  it('a signing code’s short address is 29 squares at the highest level, with the company’s mark in the middle', () => {
    const { container, getByTestId } = render(<SigningLinkCode url="HTTPS://PRTS.CO/G/S/0123456789ABCDE" label="Signing code for a paper" />)
    expect(squares(container)).toBe(29)
    expect(getByTestId('signing-link-code').getAttribute('data-code-level')).toBe('H')
    const mark = container.querySelector('svg image')
    expect(mark?.getAttribute('href')).toBe('/brand/click-mark.png')
    // A fifth of the code's width, in the middle: the corner squares, seven wide, are nowhere near it.
    const side = Number(mark?.getAttribute('width'))
    const from = Number(mark?.getAttribute('x'))
    const grid = 29 + 2 * PAY_QR_QUIET_MODULES
    expect(side / grid).toBeCloseTo(0.2, 1)
    expect(from - PAY_QR_QUIET_MODULES).toBeGreaterThan(8)
    expect(from + side - PAY_QR_QUIET_MODULES).toBeLessThan(29 - 8)
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe('Signing code for a paper')
  })

  it('every token a code can be made with keeps the code at 29 squares', () => {
    for (const token of ['000000000000000', 'ZZZZZZZZZZZZZZZ', 'HJKMNPQRSTVWXYZ', '9A8B7C6D5E4F3G2']) {
      const { container } = render(<SigningLinkCode url={`HTTPS://PRTS.CO/G/S/${token}`} label="x" />)
      expect(squares(container), token).toBe(29)
      cleanup()
    }
  })

  it('one person’s signing link stays the plain code it was: 45 squares, no mark', () => {
    const { container, getByTestId } = render(<SigningLinkCode url={`https://clicktooling.com/contract/accept?t=${'b'.repeat(64)}`} label="x" />)
    // 107 characters, one past what 41 squares hold at this level. Unchanged by this file's short address.
    expect(squares(container)).toBe(45)
    expect(getByTestId('signing-link-code').getAttribute('data-code-level')).toBe('M')
    expect(container.querySelector('svg image')).toBeNull()
  })

  it('a signing code made before v2.9162 stays the plain code it was', () => {
    const { container } = render(<SigningLinkCode url={`https://clicktooling.com/contract/code?c=${'b'.repeat(64)}`} label="x" />)
    expect(squares(container)).toBe(41)
    expect(container.querySelector('svg image')).toBeNull()
  })
})
