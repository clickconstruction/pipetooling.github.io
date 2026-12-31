// @vitest-environment jsdom
import { expect, it, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders as render } from '../../test/renderSmokeMocks'
import { astraLine, type AstraFleet, type AstraRow } from '../../lib/bids/astraFleet'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { RobotBidPicker } from './BidsRobotTab'
import { AstraSurfaceContext } from './AstraSurface'
import { BidPickerStandardList } from './BidPickerStandardList'

const rpc = vi.hoisted(() => vi.fn().mockResolvedValue({ data: [], error: null }))
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))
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
function picker(waiting = true, restricted = false) {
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
          restricted,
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
it('uses the current question in the drawer and drops it immediately when the work moves on', async () => {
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
  const first = dialog.getByRole('button', { name: 'P1' })
  expect(first.parentElement?.textContent).toBe('Read P1 or P2?')
  expect(dialog.getByRole('button', { name: 'P2' }).title).toBe('Open P2 in Count Tooling')
  expect(dialog.getAllByRole('listitem')).toHaveLength(5)
  expect(select).not.toHaveBeenCalled()
  rerender(picker(false))
  await screen.findByText('0', { selector: '.rr-tools button:last-child b' })
  expect(dialog.queryByRole('button', { name: 'P1' })).toBeNull()
  fireEvent.click(dialog.getByText('Open Robot Review'))
  expect(select).toHaveBeenCalledWith(bids[0])
})
it('counts bids in the searched list, switches filters and preserves standard rows elsewhere', () => {
  const { rerender } = render(picker())
  fireEvent.click(screen.getByRole('button', { name: /1 bid with open questions/ }))
  expect(screen.queryByText(/Elm School/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /1 bid ready to check/ }))
  expect(screen.getByText(/Elm School/)).toBeTruthy()
  fireEvent.change(screen.getByPlaceholderText(/Search bids/), { target: { value: 'Pine' } })
  fireEvent.click(screen.getByText('Clear filter'))
  expect(screen.getByRole('button', { name: /0 bids ready to check/ })).toBeTruthy()
  fireEvent.click(screen.getByText(/300.*Pine/))
  expect(select).toHaveBeenCalledWith(bids[0])
  rerender(<BidPickerStandardList bids={bids} prefixMap={{}} onSelectBid={select} />)
  expect(screen.queryByRole('button', { name: /with open questions|No open questions in this list/ })).toBeNull()
  expect(screen.getAllByText(/due 1\/5/)).toHaveLength(3)
})

it('previews a personal comparison without visiting or clearing it and drops it on loss of access', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const prior = { state: 'waiting', decisions: [], revision: 'x', question: 'Add a sink?' }
  rpc.mockResolvedValue({
    data: [
      { id: '1', seen: null },
      {
        id: '0',
        seen: '2026-12-29T12:30:00Z',
        revision: 'x',
        previous: prior,
        current: { ...prior, question: 'Include the second sink?' },
        notes: [
          {
            id: 'one',
            at: '2026-12-29T12:31:00Z',
            subject: 'Sink',
            choice: 'basis',
            detail: 'Verify against P4',
            revision: 'x',
          },
        ],
      },
    ],
    error: null,
  })
  const { rerender } = render(picker())
  const changed = await screen.findByRole('button', { name: /Changed since my last visit 1/ })
  expect(screen.getByText('First review')).toBeTruthy()
  fireEvent.click(changed)
  expect(screen.queryByText('First review')).toBeNull()
  fireEvent.click(screen.getByText('1 change'))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('Add a sink?')).toBeTruthy()
  expect(dialog.getByText('Include the second sink?')).toBeTruthy()
  expect(dialog.getByText('Verify against P4')).toBeTruthy()
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(rpc).toHaveBeenCalledWith('astra_bid', { p_bid: '0', p_answer: '["1"]', p_action: 'review_recap' })
  expect(select).not.toHaveBeenCalled()
  expect(screen.getByText('1 change')).toBeTruthy()
  rerender(picker(true, true))
  expect(screen.queryByText('Verify against P4')).toBeNull()
  expect(screen.queryByText('1 change')).toBeNull()
})
it('reports a failed read without saying there were zero changes', async () => {
  rpc.mockResolvedValue({ data: null, error: null })
  render(picker())
  expect(await screen.findByText(/Some comparisons could not load/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Changed since my last visit 0/ })).toBeNull()
})
