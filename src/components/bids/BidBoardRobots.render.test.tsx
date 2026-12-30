// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { AstraFleet, AstraRow } from '../../lib/bids/astraFleet'
import { BidBoardRobots } from './BidBoardRobots'
import { AstraPickup } from './AstraPickup'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
afterEach(cleanup)
const a = { id: 'a', bid_number: '101', project_name: 'Oak Market' }
const b = { id: 'b', bid_number: '102', project_name: 'Pine Park' }
const entry: AstraRow = {
  id: 'a',
  mine: true,
  state: 'waiting',
  position: null,
  step: null,
  updated: null,
  answered: false,
  queuedAt: null,
}
const fleet: AstraFleet = {
  checker: 'enabled',
  checkedAt: null,
  asOf: '',
  busy: false,
  blocked: 0,
  queued: 3,
  review: 0,
  recovery: 0,
  pickup: { enabled: true, version: '1', ready: 12 },
  rows: [entry, { ...entry, id: 'b', mine: false }, { ...entry, state: 'ready', id: 'c' }],
}
const makeProps = () => ({
  role: 'dev',
  bids: new Map([
    [a.id, a],
    [b.id, b],
  ]),
  waiting: [a, b],
  failed: false,
  retry: vi.fn(),
  openBoard: vi.fn(),
  addPlans: vi.fn(),
  astra: {
    fleet,
    open: vi.fn(),
    board: null,
    console: null,
    line: () => null,
    summary: <AstraPickup role="dev" fleet={fleet} refresh={vi.fn()} />,
  },
})
const button = (name: string) => screen.getByRole('button', { name })
it('starts closed, separates overlapping counts and opens the one personal request without changing pickup', () => {
  const props = makeProps()
  render(<BidBoardRobots {...props} />)
  expect(button('Robots').getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('switch')).toBeNull()
  fireEvent.click(button('1 needs you'))
  expect(props.astra.open).toHaveBeenCalledWith('a')
  fireEvent.click(button('2 need plans'))
  fireEvent.click(screen.getAllByRole('button', { name: 'Link plans' })[1]!)
  expect(props.addPlans).toHaveBeenCalledWith(b)
  fireEvent.click(button('← All robot details'))
  expect(screen.getByText(/3 queued/)).toBeTruthy()
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
  fireEvent.click(button('Robots'))
  expect(screen.queryByRole('switch')).toBeNull()
  fireEvent.click(button('Robot Board'))
  expect(props.openBoard).toHaveBeenCalledOnce()
})
it('lists the right requests, then recovers when the list clears during refresh', () => {
  const props = makeProps()
  props.astra.fleet = { ...fleet, rows: [entry, { ...entry, id: 'b', state: 'review' }] }
  const { rerender } = render(<BidBoardRobots {...props} />)
  fireEvent.click(button('2 need you'))
  const row = screen.getByText(/Pine Park/).parentElement?.parentElement
  if (!row) throw new Error('missing request')
  fireEvent.click(within(row).getByRole('button', { name: 'Review' }))
  expect(props.astra.open).toHaveBeenCalledWith('b')
  props.astra.fleet = { ...fleet, rows: [] }
  rerender(<BidBoardRobots {...props} />)
  fireEvent.click(button('Add plans'))
  expect(screen.getAllByRole('button', { name: 'Link plans' })).toHaveLength(2)
})
it('falls back to the Robot Board when a request is no longer in the visible bid list', () => {
  const props = makeProps()
  props.bids.delete('a')
  render(<BidBoardRobots {...props} />)
  fireEvent.click(button('1 needs you'))
  expect(props.openBoard).toHaveBeenCalledOnce()
  expect(props.astra.open).not.toHaveBeenCalled()
})
it('keeps plans available during errors and offers retry without reporting a false zero', () => {
  const props = makeProps()
  const { rerender } = render(<BidBoardRobots {...props} astra={null} failed />)
  fireEvent.click(button('Status unknown · Retry'))
  expect(props.retry).toHaveBeenCalledOnce()
  fireEvent.click(button('2 need plans'))
  expect(screen.queryByText(/0 working/)).toBeNull()
  rerender(<BidBoardRobots {...props} waiting={[]} astra={null} />)
  expect(screen.queryByRole('region')).toBeNull()
})
it.each([
  'dev',
  'estimator',
  'assistant',
  'controller',
  'master_technician',
  'superintendent',
  'primary',
  'helpers',
  'subcontractor',
])('respects %s tab access and keeps the pickup setting private', (role) => {
  const props = makeProps()
  render(<BidBoardRobots {...props} role={role} />)
  if (['primary', 'helpers', 'subcontractor'].includes(role)) {
    expect(screen.queryByRole('region')).toBeNull()
    return
  }
  fireEvent.click(button('Robots'))
  expect(!!screen.queryByRole('switch')).toBe(role === 'dev')
})
it('shows stale idle checks while collapsed and recovers in place without opening the switch', () => {
  const props = makeProps()
  const old = { ...fleet, queued: 0, asOf: '2026-12-30T04:00:00Z', checkedAt: '2026-12-17T04:00:00Z' }
  props.astra.fleet = old
  const { rerender } = render(<BidBoardRobots {...props} />)
  expect(within(button('Robots')).getByText(/Overdue/)).toBeTruthy()
  expect(button('Robots').getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('switch')).toBeNull()
  props.astra.fleet = { ...old, checkedAt: old.asOf }
  rerender(<BidBoardRobots {...props} />)
  expect(within(button('Robots')).getByText(/Available/)).toBeTruthy()
  expect(button('Robots').getAttribute('aria-expanded')).toBe('false')
  rerender(<BidBoardRobots {...props} failed />)
  expect(screen.queryByText(/Available/)).toBeNull()
  expect(button('Status unknown · Retry')).toBeTruthy()
})
