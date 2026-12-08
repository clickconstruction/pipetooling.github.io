// @vitest-environment jsdom
/**
 * Render smoke for the fixtures check on the Counts tab (punch list #468, step 2): on a bid set Beside me the
 * robot's side draws from the moment it has written its fixtures, before its seal, and the fixtures window stays
 * shut until every row has its answer, seal or no seal. A bid set Blind draws no check and opens at the seal, as
 * it did. The hooks are mocked at their module boundary; the card and the kernel have their own tests.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { BidsCountsTab } from './BidsCountsTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

const robot = vi.hoisted(() => ({
  progressRow: null as Record<string, unknown> | null,
  checkPull: null as Record<string, unknown> | null,
  checkRows: [] as Array<Record<string, unknown>>,
  checkEnabled: [] as boolean[],
  windowEnabled: [] as boolean[],
  open: vi.fn(async () => ({ rows: 3, first: true })),
  answer: vi.fn(async () => ({ answered: 1, rows: 3, checked: false })),
  take: vi.fn(async () => ({ added: 2, updated: 0, pull_id: 'pull-1' })),
}))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'estimator' })
})
vi.mock('../../hooks/useRobotProgress', () => ({
  useRobotProgress: () => ({ rows: robot.progressRow ? [robot.progressRow] : [], byBid: new Map(), reload: () => {} }),
}))
vi.mock('../../hooks/useRobotFixtures', () => ({
  useRobotFixtures: (_bidId: string | null, enabled: boolean) => {
    robot.windowEnabled.push(enabled)
    return {
      state: enabled ? { kind: 'ready', pull: { id: 'pull-1', bid_id: 'zz-1', source: 'robot', read_at: '2026-12-07T15:00:00Z' }, rows: [] } : { kind: 'idle' },
      reload: () => {},
      take: robot.take,
      untake: async () => ({ removed: 0, restored: 0, kept: 0 }),
      untakeRows: async () => ({ removed: 0, restored: 0, kept: 0 }),
      setAside: async () => ({ set_aside: 0 }),
      putBack: async () => ({ put_back: 0, landed: 0 }),
      price: async () => ({ priced_by_book: 0, priced_by_robot: 0 }),
    }
  },
}))
vi.mock('../../hooks/useRobotFixturesCheck', () => ({
  useRobotFixturesCheck: (_bidId: string | null, enabled: boolean) => {
    robot.checkEnabled.push(enabled)
    return {
      state: enabled && robot.checkPull ? { kind: 'ready', pull: robot.checkPull, rows: robot.checkRows, missed: [] } : { kind: 'idle' },
      reload: () => {},
      open: robot.open,
      answer: robot.answer,
      addMissed: async () => 'm1',
      removeMissed: async () => {},
    }
  },
}))

const ISO = '2026-12-07T15:00:00Z'
const sealedRow = { bid_id: 'zz-1', shell_bid_id: 'zz-1', shell_bid_number: '555', run_status: 'locked', claimed_at: ISO, plans_filed: true, read_at: ISO, counted_at: null, priced_at: null, locked_at: ISO, scored_at: null, questions_at: null, heartbeat_at: null, heartbeat_state: null, heartbeat_stage: null, heartbeat_progress: null, heartbeat_is_round: false, key_label: null, key_last_seen_at: null, median_minutes: null, fixtures_at: ISO, fixtures_found: 3, fixtures_sure: 3, fixtures_taken: 0, fixtures_set_aside: 0, assisted_at: null }
const unsealedRow = { ...sealedRow, run_status: 'open', locked_at: null, fixtures_found: 3 }
const checkRow = (p: Record<string, unknown>) => ({ unit: 'ea', per_sheet: [], ...p })
const threeRows = [
  checkRow({ id: 'pr-wc', tag: 'WC-1', name: 'Water closet', count: 5, sequence_order: 1 }),
  checkRow({ id: 'pr-fd', tag: 'FD-1', name: 'Floor drain', count: 8, sequence_order: 2 }),
  checkRow({ id: 'pr-bfp', tag: 'BFP-1', name: 'Backflow preventer', count: 1, sequence_order: 3 }),
]

const bidOf = (way: 'beside' | 'blind') => ({ id: 'zz-1', bid_number: '555', project_name: 'ZZ Test Robot check', address: null, customers: null, bids_gc_builders: null, alternate_group_tags: [], count_tooling_plans_link: null, bid_date_sent: null, robot_opt_out: false, robot_way: way }) as unknown as BidWithBuilder

function renderTab(bid: BidWithBuilder) {
  return renderWithProviders(
    <BidsCountsTab
      bids={[bid]}
      selectedBidForCounts={bid}
      narrowViewport640={false}
      bidPreview={{ openBidPreviewFromBid: () => {} } as unknown as Parameters<typeof BidsCountsTab>[0]['bidPreview']}
      countRows={[]}
      setCountRows={() => {}}
      refreshAfterCountsChange={() => {}}
      skipNextLoadCountRowsRef={{ current: false }}
      activeBidVersionId={null}
      onSelectBid={() => {}}
      onClose={() => {}}
      ledgerPrefixMap={{} as Parameters<typeof BidsCountsTab>[0]['ledgerPrefixMap']}
      onlyMyBids={false}
      setOnlyMyBids={() => {}}
      isMyBid={() => true}
    />,
  )
}

beforeEach(() => {
  robot.progressRow = unsealedRow
  robot.checkPull = { id: 'pull-1', read_at: ISO, check_opened_at: null, checked_at: null }
  robot.checkRows = []
  robot.checkEnabled.length = 0
  robot.windowEnabled.length = 0
  robot.open.mockClear()
  robot.answer.mockClear()
  robot.take.mockClear()
})

describe('BidsCountsTab · the fixtures check', () => {
  it('a bid beside her draws the shut side before the seal, and the press opens the check on the read', async () => {
    renderTab(bidOf('beside'))
    const side = await screen.findByTestId('robot-fixtures-check')
    expect(side.getAttribute('data-stage')).toBe('shut')
    expect(side.textContent).toContain('3 fixtures found.')
    expect(screen.queryByTestId('counts-robot-fixtures')).toBeNull()
    expect(robot.windowEnabled.every((on) => on === false)).toBe(true)
    fireEvent.click(screen.getByTestId('robot-check-open'))
    await waitFor(() => expect(robot.open).toHaveBeenCalledWith('pull-1'))
  })

  it('the seal does not open the window on a bid beside her: the check does', async () => {
    robot.progressRow = sealedRow
    renderTab(bidOf('beside'))
    await screen.findByTestId('robot-fixtures-check')
    expect(screen.queryByTestId('counts-robot-fixtures')).toBeNull()
    expect(robot.windowEnabled.every((on) => on === false)).toBe(true)
  })

  it('an open check draws its rows, and an answer presses its door', async () => {
    robot.checkPull = { id: 'pull-1', read_at: ISO, check_opened_at: ISO, checked_at: null }
    robot.checkRows = threeRows
    renderTab(bidOf('beside'))
    const drawn = await screen.findAllByTestId('robot-check-row')
    expect(drawn).toHaveLength(3)
    expect(screen.queryByTestId('counts-robot-fixtures')).toBeNull()
    fireEvent.click(within(drawn[0] as HTMLElement).getByRole('button', { name: 'Right' }))
    await waitFor(() => expect(robot.answer).toHaveBeenCalledWith('pr-wc', 'right', null, null))
  })

  it('a checked read opens the window, and the press takes the right and the fixed into her count', async () => {
    robot.checkPull = { id: 'pull-1', read_at: ISO, check_opened_at: ISO, checked_at: ISO }
    robot.checkRows = [
      { ...threeRows[0], check_answer: 'right' },
      { ...threeRows[1], check_answer: 'wrong_count', check_count: 6 },
      { ...threeRows[2], check_answer: 'set_aside', set_aside_reason: 'by_others' },
    ]
    renderTab(bidOf('beside'))
    expect(await screen.findByTestId('counts-robot-fixtures')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take 2 into my count' }))
    await waitFor(() => expect(robot.take).toHaveBeenCalledWith(['pr-wc', 'pr-fd'], null, []))
    await screen.findByText('2 fixtures added from the robot.')
  })

  it('a bid set Blind draws no check and reads nothing of one', () => {
    renderTab(bidOf('blind'))
    expect(screen.queryByTestId('robot-fixtures-check')).toBeNull()
    expect(screen.queryByTestId('counts-robot-fixtures')).toBeNull()
    expect(robot.checkEnabled.every((on) => on === false)).toBe(true)
  })

  it('a bid set Blind opens its window at the seal, as it did', async () => {
    robot.progressRow = sealedRow
    renderTab(bidOf('blind'))
    expect(await screen.findByTestId('counts-robot-fixtures')).toBeTruthy()
    expect(screen.queryByTestId('robot-fixtures-check')).toBeNull()
  })
})
