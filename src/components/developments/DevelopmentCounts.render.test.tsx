// @vitest-environment jsdom
/**
 * The count tiles' card on a phone (finding 1059, punch list #491): the card opens as a sheet under the tiles, and
 * each press in it stands a fingertip each way: a row's door, the foot's door and the close mark. At a desk the
 * same presses stay the size of their words.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { CountCard, CountKey } from '../../lib/developments/countCards'
import { PHONE_PRESS_FLOOR_PX } from '../../lib/phonePressFloor'
import { DevelopmentCounts, type CountTileSpec } from './DevelopmentCounts'

const CARD: CountCard = {
  head: '2 change orders need you',
  headMeta: 'signed first, then the oldest',
  groups: [
    {
      label: 'Needs you',
      state: '2',
      rows: [
        { key: 'a', door: { kind: 'changeOrder', estimateNumber: 301 }, number: 'CO 1', name: 'ZZ Test job · Add floor drains', value: null, meta: 'Draft', press: null },
        { key: 'b', door: { kind: 'changeOrder', estimateNumber: 302 }, number: 'CO 2', name: 'ZZ Test job · Reroute the main', value: null, meta: 'Draft', press: null },
      ],
    },
  ],
  more: 0,
  folded: null,
  foot: { door: 'changeOrders', label: 'Go to Change orders ›', note: null },
  empty: null,
}
const TILES: CountTileSpec[] = [{ key: 'changeOrders' as CountKey, cap: 'Change orders', value: '2 need you', sub: '2 drafts', tone: 'amber' }]
const CARDS = { changeOrders: CARD } as Record<CountKey, CountCard>

const FLOOR = `${PHONE_PRESS_FLOOR_PX}px`
const stands = (el: HTMLElement) => ({ w: el.style.minWidth, h: el.style.minHeight })

afterEach(cleanup)

describe('the count tiles’ card', () => {
  it('on a phone opens as a sheet whose presses each stand a fingertip', () => {
    const onRow = vi.fn()
    const onFoot = vi.fn()
    renderWithProviders(<DevelopmentCounts tiles={TILES} cards={CARDS} phone onRow={onRow} onFoot={onFoot} />)
    fireEvent.click(within(screen.getByTestId('development-count-changeOrders')).getByRole('button'))
    const sheet = within(screen.getByTestId('development-count-sheet'))
    for (const name of ['CO 1', 'CO 2', 'Go to Change orders ›', 'Close']) {
      expect(stands(sheet.getByRole('button', { name })), name).toEqual({ w: FLOOR, h: FLOOR })
    }
    fireEvent.click(sheet.getByRole('button', { name: 'CO 2' }))
    expect(onRow.mock.calls).toEqual([[{ kind: 'changeOrder', estimateNumber: 302 }]])
  })

  it('at a desk keeps each press the size of its words', () => {
    renderWithProviders(<DevelopmentCounts tiles={TILES} cards={CARDS} phone={false} onRow={() => {}} onFoot={() => {}} />)
    fireEvent.click(within(screen.getByTestId('development-count-changeOrders')).getByRole('button'))
    const card = within(screen.getByTestId('development-count-card'))
    for (const name of ['CO 1', 'Go to Change orders ›']) {
      expect(stands(card.getByRole('button', { name })), name).toEqual({ w: '', h: '' })
    }
    expect(card.queryByRole('button', { name: 'Close' })).toBeNull()
  })
})
