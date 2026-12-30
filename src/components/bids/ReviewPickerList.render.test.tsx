// @vitest-environment jsdom
import { expect, it, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders as render } from '../../test/renderSmokeMocks'
import { astraLine, type AstraFleet, type AstraRow } from '../../lib/bids/astraFleet'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { RobotBidPicker } from './BidsRobotTab'
import { AstraSurfaceContext } from './AstraSurface'
import { BidPickerStandardList } from './BidPickerStandardList'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
const bids = ['Pine Hall', 'Elm School', 'Ash Center'].map((project_name, i) => ({
  id: String(i),
  bid_number: String(300 + i),
  project_name,
  estimator_id: 'me',
  robot_way: 'beside',
  bid_due_date: '2027-01-05',
})) as BidWithBuilder[]
const select = vi.fn()
function picker(waiting = true) {
  const rows: AstraRow[] = bids.map(({ id }, i) => ({
    id,
    mine: true,
    state: i === 0 && waiting ? 'waiting' : 'review',
    step: 'takeoff',
    priced: true,
    hidden: i === 2,
    updated: null,
    position: null,
    queuedAt: null,
    answered: false,
  }))
  const fleet: AstraFleet = {
    checker: 'enabled',
    checkedAt: null,
    asOf: '2026-12-30T12:00:00Z',
    busy: false,
    queued: 0,
    blocked: 1,
    review: 1,
    recovery: 0,
    rows,
    teamQuestions: [
      { id: '0', owner: 'me', question: 'Read P1 or P2?' },
      { id: '2', owner: 'me', question: 'Private?' },
    ],
  }
  const row = (id: string) => rows.find((item) => item.id === id)
  const line = (id: string) => {
    const item = row(id)
    return item ? astraLine(fleet, item) : null
  }
  return (
    <AstraSurfaceContext.Provider
      value={{ fleet, row, line, open: vi.fn(), board: null, summary: null, console: null }}
    >
      <RobotBidPicker
        bids={bids}
        onlyMine={false}
        setMine={vi.fn()}
        isMine={() => true}
        prefixMap={{}}
        select={select}
        review={{
          userId: 'me',
          restricted: false,
          trainingIds: [],
          reads: { astra: 'read', questions: 'read', work: 'read' },
          refresh: vi.fn(),
          lineFor: (b) => line(b.id),
          questions: new Map(),
          capped: false,
        }}
      />
    </AstraSurfaceContext.Provider>
  )
}
it('uses the current question in the drawer and drops it immediately when the work moves on', () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const { rerender } = render(picker())
  expect(screen.queryByText('Private?')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Show 1 open question/ }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('Read P1 or P2?')).toBeTruthy()
  expect(dialog.getAllByRole('listitem')).toHaveLength(5)
  expect(select).not.toHaveBeenCalled()
  rerender(picker(false))
  expect(dialog.queryByText('Read P1 or P2?')).toBeNull()
  fireEvent.click(dialog.getByText('Open Robot Review'))
  expect(select).toHaveBeenCalledWith(bids[0])
})
it('counts bids in the searched list, switches filters and preserves standard rows elsewhere', () => {
  const { rerender } = render(picker())
  fireEvent.click(screen.getByRole('button', { name: /With questions 1/ }))
  expect(screen.queryByText(/Elm School/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Ready to review 1/ }))
  expect(screen.getByText(/Elm School/)).toBeTruthy()
  fireEvent.change(screen.getByPlaceholderText(/Search bids/), { target: { value: 'Pine' } })
  fireEvent.click(screen.getByText('Clear filter'))
  expect(screen.getByRole('button', { name: /Ready to review 0/ })).toBeTruthy()
  fireEvent.click(screen.getByText(/300.*Pine/))
  expect(select).toHaveBeenCalledWith(bids[0])
  rerender(<BidPickerStandardList bids={bids} prefixMap={{}} onSelectBid={select} />)
  expect(screen.queryByRole('button', { name: /With questions/ })).toBeNull()
  expect(screen.getAllByText(/due 1\/5/)).toHaveLength(3)
})
