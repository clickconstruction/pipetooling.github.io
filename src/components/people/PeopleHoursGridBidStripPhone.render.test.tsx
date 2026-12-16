// @vitest-environment jsdom
/**
 * People → Hours, a day's bids in the week grid (punch list #488): on a phone the cell is one press, so the strip is a picture and the day's sheet says the words.
 * Every person, bid and time here is made up.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { createRef } from 'react'

vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => true }))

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

describe('PeopleHoursGrid, a day’s bids on a phone', () => {
  it('draws the strip as a picture, since the cell is one press already, and the cell says the count', () => {
    const { container } = renderGrid()
    expect(container.querySelectorAll('[data-bid-strip="picture"]')).toHaveLength(2)
    expect(container.querySelector('[data-bid-strip="press"]')).toBeNull()
    expect(screen.getByRole('button', { name: `Open day actions for ${PERSON} on 2026-10-06, Bids · 3` })).toBeTruthy()
    expect(screen.getByRole('button', { name: `Open day actions for ${PERSON} on 2026-10-05` })).toBeTruthy()
  })

  it('says Bids · N on the day’s sheet, with every press the sheet had', () => {
    renderGrid()
    fireEvent.click(screen.getByRole('button', { name: `Open day actions for ${PERSON} on 2026-10-06, Bids · 3` }))
    expect(screen.getByTestId('day-sheet-bids').textContent).toBe('Bids · 3')
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
    expect(screen.getByText('Open My Time')).toBeTruthy()
  })

  it('has no line on the sheet of a day with no kept list', () => {
    renderGrid()
    fireEvent.click(screen.getByRole('button', { name: `Open day actions for ${PERSON} on 2026-10-05` }))
    expect(screen.queryByTestId('day-sheet-bids')).toBeNull()
  })
})
