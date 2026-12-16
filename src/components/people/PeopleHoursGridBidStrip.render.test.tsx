// @vitest-environment jsdom
/**
 * People → Hours, a day's bids in the week grid (punch list #488): a thin strip in a day's cell, one block a kept bid, a press that says Bids · N, and one muted line in the week's total.
 * Every person, bid and time here is made up.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { createRef } from 'react'

vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => false }))

import { PeopleHoursGrid } from './PeopleHoursGrid'
import type { UserRow } from '../../hooks/usePeopleRoster'
import { buildBidDayStrip, type BidDayStrip } from '../../lib/clock/bidDayStrip'
import type { BidDayKeptRow } from '../../lib/clock/bidDayLabels'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const PERSON = 'ZZ Test Estimator'
const DAYS = ['2026-10-05', '2026-10-06', '2026-10-07']
const kept = (bidId: string, changes: number): BidDayKeptRow => ({ bidId, state: 'kept', source: 'app', seenSeconds: 600, tabs: ['pricing'], changes, seen: null })
// Monday kept no list. Tuesday kept three bids and Wednesday two, one of them Tuesday's.
const STRIPS: Record<string, BidDayStrip | null> = {
  '2026-10-06': buildBidDayStrip([kept('b1', 3), kept('b2', 0), kept('b3', 1)]),
  '2026-10-07': buildBidDayStrip([kept('b1', 1), kept('b4', 0)]),
}

function renderGrid(withStrips = true) {
  const openHoursMyTimeForGridCell = vi.fn()
  const utils = renderWithProviders(
    <PeopleHoursGrid
      hoursTableScrollRef={createRef<HTMLDivElement>()}
      hoursGridFirstColW={160}
      hoursDays={DAYS}
      showPeopleForHours={[PERSON]}
      peopleHoursPendingByCellMap={new Map()}
      liveByCell={new Map()}
      jobHighlightPeople={new Set()}
      jobHighlightCells={new Set()}
      hoursFlashWorkDate={null}
      hoursFlashPersonName={null}
      hoursDaysCorrect={new Set()}
      users={[{ id: 'u-1', email: null, name: PERSON, role: 'estimator', notes: null, phone: null, login_attached_at: '2026-10-01T12:00:00Z' } satisfies UserRow]}
      canEditCrewJobs={true}
      canAccessHours={true}
      canAccessPay={true}
      hasUnassignedCorrectDays={() => false}
      canEditHours={() => true}
      isCorrectDayMissingJob={() => false}
      getHoursGridDisplayHours={() => 8}
      moveHoursRow={() => {}}
      setHoursUnassignedModal={() => {}}
      setHoursDayAuditModal={() => {}}
      openHoursMyTimeForGridCell={openHoursMyTimeForGridCell}
      setPendingCellPopover={() => {}}
      toggleHoursDayCorrect={() => {}}
      saveHours={() => {}}
      openManualHoursDraftFromBlur={() => {}}
      bidStripForCell={withStrips ? (_person, day) => STRIPS[day] ?? undefined : undefined}
    />,
  )
  return { ...utils, openHoursMyTimeForGridCell }
}

describe('PeopleHoursGrid, a day’s bids on a wide screen', () => {
  it('draws one block a kept bid in the day’s cell, and no strip on a day with no kept list', () => {
    const { container } = renderGrid()
    const cells = [...container.querySelectorAll('tbody tr td')].slice(1, 4)
    expect(cells.map((td) => td.querySelectorAll('[data-bid-strip-block]').length)).toEqual([0, 3, 2])
    // No word goes in the cell: the hours stay what is read.
    expect(container.querySelector('[data-bid-strip-words]')).toBeNull()
  })

  it('says Bids · N on a hover and on a press, and takes the words back', () => {
    const { container } = renderGrid()
    const strip = screen.getByRole('button', { name: 'Bids · 3' })
    expect(strip.getAttribute('title')).toBe('Bids · 3')
    fireEvent.click(strip)
    expect(container.querySelector('[data-bid-strip-words]')?.textContent).toBe('Bids · 3')
    fireEvent.click(strip)
    expect(container.querySelector('[data-bid-strip-words]')).toBeNull()
    fireEvent.click(strip)
    fireEvent.blur(strip)
    expect(container.querySelector('[data-bid-strip-words]')).toBeNull()
  })

  it('counts each bid once in the week’s total, under the hours', () => {
    const { container } = renderGrid()
    const line = container.querySelector('[data-hours-row-bids]')
    expect(line?.textContent).toBe('4 bids')
    expect(line?.getAttribute('title')).toBe('4 different bids on the days of this week whose list was kept')
    expect(line?.closest('td')?.textContent).toContain('24:00:00')
  })

  it('keeps every cell as it was: the hours box, and the My Time corner with its press', () => {
    const { container, openHoursMyTimeForGridCell } = renderGrid()
    expect(container.querySelectorAll('td input[type="text"]')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: `Open My Time for ${PERSON} on 2026-10-06` }))
    expect(openHoursMyTimeForGridCell).toHaveBeenCalledWith(PERSON, '2026-10-06')
  })

  it('draws nothing new when no day has a strip', () => {
    const { container } = renderGrid(false)
    expect(container.querySelector('[data-bid-strip]')).toBeNull()
    expect(container.querySelector('[data-hours-row-bids]')).toBeNull()
  })
})
