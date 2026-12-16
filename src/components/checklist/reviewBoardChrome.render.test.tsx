// @vitest-environment jsdom
/**
 * Render smoke for a review tile's corner arrow (finding 952). On a 375 point phone the middle tile's heading,
 * *OUTSTANDING*, fills the tile, and its last letter drew under the arrow. The arrow keeps a row of its own.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { REVIEW_TILE_ARROW_SIZE_PX, REVIEW_TILE_ARROW_TOP_PX, REVIEW_TILE_HEADING_TOP_PX, reviewFoldHeader, reviewTile } from './reviewBoardChrome'

describe('a review tile · the corner arrow has a row of its own (finding 952)', () => {
  it('starts the heading under the arrow, whatever the caption’s length', () => {
    render(<div>{reviewTile('Outstanding', 15, 'red', { text: 'one-offs · 4 people · oldest 222 days', ok: false }, true, () => {})}</div>)
    const tile = screen.getByRole('button', { name: /Outstanding/ })
    const arrow = screen.getByTestId('review-tile-arrow')
    // The arrow's box: its top and one line of its own size.
    expect(arrow.style.top).toBe(`${REVIEW_TILE_ARROW_TOP_PX}px`)
    expect(arrow.style.fontSize).toBe(`${REVIEW_TILE_ARROW_SIZE_PX}px`)
    expect(arrow.style.lineHeight).toBe('1')
    // The tile's first row of words starts at its top padding, at or under the arrow's foot.
    expect(tile.style.paddingTop).toBe(`${REVIEW_TILE_HEADING_TOP_PX}px`)
    expect(REVIEW_TILE_HEADING_TOP_PX).toBeGreaterThanOrEqual(REVIEW_TILE_ARROW_TOP_PX + REVIEW_TILE_ARROW_SIZE_PX)
  })

  it('still says the tile whole to a screen reader, and hides the arrow from it', () => {
    render(<div>{reviewTile('To sign off', 4, 'blue', { text: 'tap to review & sign off', ok: false }, false, () => {})}</div>)
    expect(screen.getByRole('button', { name: 'To sign off — 4. tap to review & sign off' })).toBeTruthy()
    expect(screen.getByTestId('review-tile-arrow').getAttribute('aria-hidden')).toBe('true')
  })
})

describe('a review fold’s head · the count stays on one line', () => {
  it('keeps *3 open* whole beside a long name, which takes the second line itself', () => {
    render(<div>{reviewFoldHeader('Dispatch & estimator inboxes', '3 open', 'red', false, () => {})}</div>)
    const badge = screen.getByTestId('review-fold-badge')
    expect(badge.textContent).toBe('3 open')
    expect(badge.style.whiteSpace).toBe('nowrap')
    // The count and the arrow keep their width, and the name is the part that folds.
    expect((badge.parentElement as HTMLElement).style.flexShrink).toBe('0')
    expect((screen.getByText('Dispatch & estimator inboxes') as HTMLElement).style.minWidth).toBe('0')
  })

  it('draws no count while it is not read', () => {
    render(<div>{reviewFoldHeader('Review: completed work', null, 'blue', true, () => {})}</div>)
    expect(screen.queryByTestId('review-fold-badge')).toBeNull()
  })
})
