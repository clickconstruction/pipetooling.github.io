// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { fireEvent, screen, render } from '@testing-library/react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraFleet } from '../../lib/bids/astraFleet'
import { AstraSurfaceContext } from './AstraSurface'
import { BidsRobotTab } from './BidsRobotTab'
import { TeamQuestions } from './TeamQuestions'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))
const bid = {
  id: 'b',
  estimator_id: 'a',
  estimator: { id: 'a', name: 'Cam' },
  project_name: 'Test Hall',
  robot_way: 'beside',
  bid_due_date: '2027-01-09',
} as BidWithBuilder
const fleet = {
  checker: 'enabled',
  rows: [],
  teamQuestions: [
    { id: 'b', owner: 'a', question: 'Which detail?' },
    { id: 'other', owner: 'a', question: 'Not loaded' },
  ],
} as unknown as AstraFleet

it('lists the open team question and routes it to the correct review', () => {
  const select = vi.fn()
  render(
    <TeamQuestions
      fleet={fleet}
      bids={new Map([[bid.id, bid]])}
      select={select}
    />,
  )
  fireEvent.click(screen.getByText('1 open question across the team'))
  expect(screen.getByText('Which detail?')).toBeTruthy()
  expect(screen.queryByText('Not loaded')).toBeNull()
  expect(screen.getByText(/Cam · Due/)).toBeTruthy()
  fireEvent.click(screen.getByText('Open Robot Review'))
  expect(select).toHaveBeenCalledWith(bid)
})
it('shows teammates the question without invoking private reads, and removes it on refresh', () => {
  const show = (f: AstraFleet, restricted = false) => (
    <AstraSurfaceContext.Provider
      value={{
        fleet: f,
        line: () => null,
        open: vi.fn(),
        board: null,
        console: null,
        summary: null,
      }}
    >
      <BidsRobotTab
        bid={bid}
        userId="reader"
        restricted={restricted}
        trade="Plumbing"
        questions={['Private']}
        questionRead="read"
        refreshQuestions={vi.fn()}
        status={vi.fn()}
        plans={vi.fn()}
        edit={vi.fn()}
        needs={vi.fn()}
        legacyWork={false}
        statusOpen={false}
      />
    </AstraSurfaceContext.Provider>
  )
  const { rerender } = render(show(fleet))
  expect(screen.getByText('Which detail?')).toBeTruthy()
  expect(screen.getByText(/Read only/)).toBeTruthy()
  expect(
    screen.queryByText(/Private|Answer and resume|Your saved answers/),
  ).toBeNull()
  expect(screen.queryByRole('textbox')).toBeNull()
  rerender(show(fleet, true))
  expect(screen.queryByText('Which detail?')).toBeNull()
  rerender(show({ ...fleet, teamQuestions: [] }))
  expect(screen.queryByText('Which detail?')).toBeNull()
  expect(rpc).not.toHaveBeenCalled()
})
