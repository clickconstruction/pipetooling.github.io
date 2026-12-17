// @vitest-environment jsdom
/**
 * AI mode's next step (punch list #517, PR 1): the button says one thing and a press opens that thing.
 * Which step a bid gets is `lib/bids/aiBoard`, pinned by its own test. This pins the doors.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { BidFlowFacts } from '../../lib/bids/bidFlow'
import type { GcPacket } from '../../lib/bids/gcPackets'
import type { RobotLine } from '../../lib/bids/robotLine'
import type { RobotRowInput } from '../../lib/bids/robotRowState'

const facts: BidFlowFacts = { hasRfq: false, hasCounts: false, hasTakeoffLines: false, hasPriceAssignments: false, hasRoom: false }
vi.mock('../../hooks/useBidFlowFacts', () => ({
  useBidFlowFacts: (ids: string[]) => ({ factsByBid: Object.fromEntries(ids.map((id) => [id, facts])), loading: false }),
}))
const land = vi.hoisted(() => vi.fn())
vi.mock('../../lib/bids/bidFlowLanding', () => ({ landOnBidFlowTarget: land }))

import { AiBidBoard } from './AiBidBoard'

const bid = (id: string, extra: Partial<BidWithBuilder> = {}) =>
  ({
    id, project_name: id, service_type_id: 'trade', outcome: null, bid_date_sent: null, bid_due_date: null,
    plans_link: 'set', estimator: null, customers: null, bids_gc_builders: null, ...extra,
  }) as BidWithBuilder
const line = (extra: Partial<RobotLine>): RobotLine => ({ group: 'none', tone: 'gray', head: 'Head.', line: 'Line.', press: null, bar: null, ...extra })
const packet = (name: string, sentOn: string | null): GcPacket => ({ key: name, gcId: name, name, versions: [], sentOn, sentValue: null, outcome: null })

function board(b: BidWithBuilder, o: { line?: RobotLine; questions?: number; packets?: GcPacket[] } = {}) {
  const doors = { open: vi.fn(), edit: vi.fn(), needs: vi.fn(), status: vi.fn() }
  render(
    <AiBidBoard
      bids={[b]} trade="trade" sets={new Map()} packets={o.packets ? { [b.id]: o.packets } : {}} visible
      open={doors.open} edit={doors.edit} refresh={vi.fn()}
      robot={{
        twinBidBySourceId: new Map(),
        inputFor: () => ({ bid: b, serviceTypeName: 'Plumbing', twinBidNumber: null, run: null, presence: null, openQuestions: o.questions ?? 0 }) as RobotRowInput,
        lineFor: () => o.line ?? null,
        onOpenStatus: doors.status, onOpenNeeds: doors.needs, onOpenTwinBid: vi.fn(),
      }}
    />,
  )
  return doors
}
const next = (label: string, name: string) => screen.getByRole('button', { name: `${label} for ${name}` })

afterEach(() => {
  cleanup()
  land.mockClear()
})

describe('AI mode · the next step opens the thing it names', () => {
  it('Add plans opens the edit window on the plans field', () => {
    const b = bid('Harbor View', { plans_link: null })
    const doors = board(b, { line: line({ press: { key: 'needs', label: 'See what it needs' } }) })
    expect(screen.getByText('Needs your attention · 1')).toBeTruthy()
    expect(screen.getAllByText('No plans linked, so the robot cannot start').length).toBe(2)
    fireEvent.click(next('Add plans', 'Harbor View'))
    expect(doors.edit).toHaveBeenCalledWith(b, { focus: 'plansLink' })
    expect(doors.open).not.toHaveBeenCalled()
  })

  it('an open question opens the questions, from the list and from the details', () => {
    const b = bid('Copper Kettle')
    const doors = board(b, { questions: 2 })
    fireEvent.click(next('Answer 2 questions', 'Copper Kettle'))
    fireEvent.click(within(screen.getByRole('complementary')).getByRole('button', { name: 'Answer 2 questions' }))
    expect(doors.needs.mock.calls).toEqual([[b], [b]])
  })

  it('what Astra waits for opens its own sheet', () => {
    const b = bid('Maple Street')
    const doors = board(b, { line: line({ group: 'waits', asks: { label: 'Check the count', why: 'It is ready' } }) })
    fireEvent.click(next('Check the count', 'Maple Street'))
    expect(doors.status).toHaveBeenCalledWith(b)
  })

  it('a step with a tab opens that tab and lands on its field', () => {
    const b = bid('Elm Park', { count_tooling_link: 'set' })
    const doors = board(b)
    expect(screen.getByText('No due date · 1')).toBeTruthy()
    fireEvent.click(next('Open Counts', 'Elm Park'))
    expect(doors.open).toHaveBeenCalledWith(b, 'counts')
    expect(land).toHaveBeenCalledWith(['counts-import-text', 'counts-import-tooling'])
  })

  it('a letter still owed keeps a sent bid here and opens the Cover Letter', () => {
    const b = bid('Pine Hall', { bid_date_sent: '2026-12-01' })
    const doors = board(b, { packets: [packet('First', '2026-12-01'), packet('Second', null)] })
    expect(screen.getByText('1 open bids')).toBeTruthy()
    fireEvent.click(next('Submit letter', 'Pine Hall'))
    expect(doors.open).toHaveBeenCalledWith(b, 'cover-letter')
  })
})
