// @vitest-environment jsdom
/**
 * ① Line Items: a line that came from a change order wears its number (punch list #511). The line says
 * *CO 1 ›* under its words, and the press runs the door. Every other line is as it was.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { JobFormFixturesSection } from './JobFormFixturesSection'
import type { FixtureRow } from '../../lib/jobs/jobFormTypes'
import { renderWithProviders } from '../../test/renderSmokeMocks'

afterEach(() => cleanup())

const fixtures: FixtureRow[] = [
  { id: 'fx-bid', name: 'Bid price', count: 1, line_unit_price: 184000, line_description: '', invoice_id: null, stage_kind: 'any' },
  { id: 'fx-drain', name: 'Floor drains, mech room', count: 1, line_unit_price: 6240, line_description: 'Two drains at the mechanical room.', invoice_id: null, stage_kind: 'any' },
  { id: 'fx-bibb', name: 'Hose bibb, north wall', count: 1, line_unit_price: 250, line_description: '', invoice_id: null, stage_kind: 'any' },
]

type Doors = ReadonlyMap<string, { label: string; title: string; onOpen: () => void }>

function renderSection(changeOrderDoors: Doors | null) {
  return renderWithProviders(
    <JobFormFixturesSection
      fixtures={fixtures}
      fixtureScopeExpandedById={{}}
      setFixtureScopeExpandedById={() => {}}
      fixturesSectionHighlight={false}
      fixturesSectionHighlightRef={{ current: null }}
      updateFixtureRow={() => {}}
      addFixtureRow={() => {}}
      removeFixtureRow={() => {}}
      moveFixtureRow={() => {}}
      onOpenSegmentGenerator={() => {}}
      onOpenStripeFixturePreview={() => {}}
      jobTotalDollars={190490}
      changeOrderDoors={changeOrderDoors}
    />,
  )
}

describe('① Line Items — a line wears its change order’s number', () => {
  it('draws the number under each line that came from a change order, and the press opens that change order', () => {
    const open1 = vi.fn()
    const open2 = vi.fn()
    renderSection(
      new Map([
        ['fx-drain', { label: 'CO 1', title: 'This line came from change order 1: Add floor drains', onOpen: open1 }],
        ['fx-bibb', { label: 'CO 2', title: 'This line came from change order 2', onOpen: open2 }],
      ]),
    )
    const doors = screen.getAllByTestId('line-change-order-door')
    expect(doors.map((d) => d.textContent)).toEqual(['CO 1 ›', 'CO 2 ›'])
    const door = screen.getByRole('button', { name: 'CO 2 ›' })
    expect(door.getAttribute('title')).toBe('This line came from change order 2')
    fireEvent.click(door)
    expect(open2).toHaveBeenCalledTimes(1)
    expect(open1).not.toHaveBeenCalled()
  })

  it('draws nothing when no line came from a change order', () => {
    renderSection(null)
    expect(screen.queryByTestId('line-change-order-door')).toBeNull()
    cleanup()
    renderSection(new Map([['fx-drain', { label: 'CO 1', title: 'This line came from change order 1', onOpen: () => {} }]]))
    expect(screen.getAllByTestId('line-change-order-door')).toHaveLength(1)
  })
})
