// @vitest-environment jsdom
/**
 * The robot line's box at the head of a bid's tabs (punch list #468, finding 1057): where the page hands a line
 * down the box holds it, and the box's layout is the stylesheet's, so an empty one can take no room.
 */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { BidRobotLineProvider, BidRobotLineSlot } from './BidRobotLineContext'

afterEach(() => cleanup())

describe('BidRobotLineSlot', () => {
  it('draws nothing outside the page, and the page\'s line inside its box', () => {
    const outside = render(<BidRobotLineSlot bidId="b1" />)
    expect(outside.container.querySelector('[data-bid-head-robot-line]')).toBeNull()
    cleanup()
    const { container } = render(
      <BidRobotLineProvider slot={(id) => <p>line of {id}</p>}>
        <BidRobotLineSlot bidId="b1" />
      </BidRobotLineProvider>,
    )
    expect(container.querySelector('[data-bid-head-robot-line]')?.textContent).toBe('line of b1')
  })

  it('a line that draws nothing leaves an empty box with no width of its own, which the stylesheet hides', () => {
    const Nothing = () => null
    const { container } = render(
      <BidRobotLineProvider slot={() => <Nothing />}>
        <BidRobotLineSlot bidId="b1" />
      </BidRobotLineProvider>,
    )
    const box = container.querySelector<HTMLElement>('[data-bid-head-robot-line]')
    expect(box?.childNodes.length).toBe(0)
    expect(box?.getAttribute('style')).toBeNull()
    const css = readFileSync('src/index.css', 'utf8')
    expect(css).toMatch(/\[data-bid-head-robot-line\]:empty \{\s*display: none;/)
    expect(css).toMatch(/\[data-bid-head-robot-line\] \{\s*flex-basis: 100%;\s*order: 1;\s*min-width: 0;/)
    expect(css).toMatch(/\[data-bid-head-robot-line\] > \* \{\s*max-width: 34rem;/)
  })
})
