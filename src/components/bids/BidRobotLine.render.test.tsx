// @vitest-environment jsdom
/**
 * A bid's robot line with its presses wired (punch list #468, step 3): what a press on the words opens for
 * each state of the bid, what the press in the line does, and that a press with no act is not drawn.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { RobotLine } from '../../lib/bids/robotLine'
import { robotRowState, type RobotRowInput, type RobotRowRun } from '../../lib/bids/robotRowState'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { BidRobotLine, type BidRobotLineDoors } from './BidRobotLine'

afterEach(() => cleanup())

const bid = (over: Partial<BidWithBuilder> = {}): BidWithBuilder =>
  ({
    id: 'h1',
    bid_number: '431',
    project_name: 'ZZ Test Winery',
    outcome: null,
    bid_date_sent: null,
    bid_value: null,
    plans_link: 'https://drive/x',
    ...over,
  }) as unknown as BidWithBuilder

const twin = bid({ id: 's1', bid_number: '482', project_name: 'ZZ Shadow Winery' })

const run = (over: Partial<RobotRowRun>): RobotRowRun => ({
  status: 'locked',
  created_at: '2026-12-01T15:00:00Z',
  locked_at: null,
  scored_at: null,
  delta_pct: null,
  shadow_bid_number: '482',
  requested_by_name: null,
  teacher_name: null,
  ...over,
})

const line = (over: Partial<RobotLine>): RobotLine => ({
  group: 'working',
  tone: 'blue',
  head: 'Working.',
  line: 'Takeoff.',
  press: null,
  bar: ['done', 'done', 'now', 'todo', 'todo'],
  ...over,
})

function mount(opts: {
  b?: BidWithBuilder
  run?: RobotRowRun | null
  shown: RobotLine | null
  hasTwin?: boolean
  left?: boolean
  inlineBackIn?: boolean
  thumb?: boolean
  counts?: boolean
}) {
  const b = opts.b ?? bid()
  const input: RobotRowInput = { bid: b, serviceTypeName: 'Plumbing', twinBidNumber: null, run: opts.run ?? null, openQuestions: 0, presence: null }
  const onOpenLeft = vi.fn()
  const doors: BidRobotLineDoors = {
    twinBidBySourceId: new Map(opts.hasTwin ? [[b.id, twin]] : []),
    inputFor: () => input,
    lineFor: () => opts.shown,
    onOpenStatus: vi.fn(),
    onOpenNeeds: vi.fn(),
    onOpenTwinBid: vi.fn(),
    onOpenLeft: opts.left === false ? undefined : onOpenLeft,
  }
  const onOpenCounts = vi.fn()
  const view = render(
    <BidRobotLine
      bid={b}
      doors={doors}
      onOpenCounts={opts.counts === false ? undefined : onOpenCounts}
      inlineBackIn={opts.inlineBackIn}
      thumb={opts.thumb}
    />,
  )
  return { ...view, b, doors, onOpenLeft, onOpenCounts, state: robotRowState(input) }
}

const words = () => screen.getByTitle('Open the robot’s sheet')

describe('BidRobotLine', () => {
  it('draws nothing for a bid with no line', () => {
    const { container } = mount({ shown: null })
    expect(container.querySelector('[data-robot-line]')).toBeNull()
  })

  it('a bid the robot is on: the words open its sheet, and Check them to see them opens the bid on Counts', () => {
    const shown = line({ group: 'waits', tone: 'amber', head: 'Waits on you.', line: 'Counts.', press: { key: 'check', label: 'Check them to see them' } })
    const m = mount({ run: run({ status: 'locked' }), shown })
    expect(m.state.kind).toBe('sealed')
    fireEvent.click(words())
    expect(m.doors.onOpenStatus).toHaveBeenCalledWith(m.b)
    fireEvent.click(screen.getByRole('button', { name: 'Check them to see them' }))
    expect(m.onOpenCounts).toHaveBeenCalledWith(m.b)
    expect(m.doors.onOpenStatus).toHaveBeenCalledTimes(1)
  })

  it('with no way to Counts from here, the check is not offered', () => {
    const shown = line({ group: 'waits', press: { key: 'check', label: 'Check them to see them' } })
    mount({ run: run({ status: 'locked' }), shown, counts: false })
    expect(screen.queryByRole('button', { name: 'Check them to see them' })).toBeNull()
  })

  it('a bid left to her: the words and Let the robot back in both open the sheet, and neither writes', () => {
    const shown = line({ group: 'left', tone: 'gray', head: 'Left to you.', line: 'No robot bids this one.', press: { key: 'back-in', label: 'Let the robot back in' }, bar: null })
    const m = mount({ b: bid({ robot_opt_out: true } as Partial<BidWithBuilder>), shown })
    expect(m.state).toMatchObject({ kind: 'off', reason: 'opt-out' })
    fireEvent.click(words())
    fireEvent.click(screen.getByRole('button', { name: 'Let the robot back in' }))
    expect(m.onOpenLeft).toHaveBeenCalledTimes(2)
    expect(m.onOpenLeft).toHaveBeenCalledWith(m.b)
  })

  it('keeps the inline return action and the status in one sheet opener in a Classic table row', () => {
    const shown = line({ group: 'left', head: 'Left to you.', line: 'No robot is on this bid.', press: { key: 'back-in', label: 'Let the robot back in' }, bar: null })
    const m = mount({ b: bid({ robot_opt_out: true } as Partial<BidWithBuilder>), shown, inlineBackIn: true })
    const action = screen.getByText('Let the robot back in')
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(action.closest('button')).toBe(words())
    fireEvent.click(action)
    fireEvent.click(screen.getByText('Left to you.'))
    expect(m.onOpenLeft).toHaveBeenCalledTimes(2)
    expect(m.onOpenLeft).toHaveBeenCalledWith(m.b)
  })

  it('keeps two separate touch targets on a phone', () => {
    const shown = line({ group: 'left', head: 'Left to you.', press: { key: 'back-in', label: 'Let the robot back in' }, bar: null })
    mount({ b: bid({ robot_opt_out: true } as Partial<BidWithBuilder>), shown, inlineBackIn: true, thumb: true })
    expect(screen.getByRole('button', { name: 'Let the robot back in' })).not.toBe(words())
  })

  it('where no sheet is wired for a bid left to her, the line is words alone', () => {
    const shown = line({ group: 'left', press: { key: 'back-in', label: 'Let the robot back in' }, bar: null })
    mount({ b: bid({ robot_opt_out: true } as Partial<BidWithBuilder>), shown, left: false })
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a scored bid with its copy: the words and Compare open the copy beside the bid', () => {
    const shown = line({ group: 'done', tone: 'green', head: 'Done.', line: 'The number.', press: { key: 'compare', label: 'Compare' } })
    const m = mount({ run: run({ status: 'scored', delta_pct: 4.2 }), shown, hasTwin: true })
    expect(m.state.kind).toBe('scored')
    fireEvent.click(words())
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    expect(m.doors.onOpenTwinBid).toHaveBeenCalledTimes(2)
    expect(m.doors.onOpenTwinBid).toHaveBeenCalledWith(twin, m.b)
  })

  it('a scored bid whose copy is not loaded: the words open the sheet and Compare is not offered', () => {
    const shown = line({ group: 'done', press: { key: 'compare', label: 'Compare' } })
    const m = mount({ run: run({ status: 'scored', delta_pct: 4.2 }), shown })
    fireEvent.click(words())
    expect(m.doors.onOpenStatus).toHaveBeenCalledWith(m.b)
    expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull()
  })

  it('a bid that needs her: the words and the press both open what it needs', () => {
    const shown = line({ group: 'blind', tone: 'amber', head: 'The robot cannot start.', line: 'No plans yet.', press: { key: 'needs', label: 'See what it needs' }, bar: null })
    const m = mount({ b: bid({ plans_link: null }), shown })
    expect(m.state.kind).toBe('needs')
    fireEvent.click(words())
    fireEvent.click(screen.getByRole('button', { name: 'See what it needs' }))
    expect(m.doors.onOpenNeeds).toHaveBeenCalledTimes(2)
  })

  it('says the whole line in its title for a pointer', () => {
    const { container } = mount({ run: run({ status: 'locked' }), shown: line({ head: 'Working.', line: 'Takeoff.' }) })
    expect(container.firstElementChild?.getAttribute('title')).toBe('Working. Takeoff.')
  })
})
