// @vitest-environment jsdom
/**
 * People → Overhead → Who makes up overhead → a bid labor cell (punch list #475, step 5): a day's office hours that
 * were split onto bids draw under their bids, beside the day's punches, and are never counted as punches. Made-up
 * people, bids and wages.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { OverheadPeopleCellModal } from './OverheadPeopleCellModal'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { buildOverheadPeopleTable } from '../../lib/overheadPeopleTable'
import { moveSplitInLines, OVERHEAD_BID_SPLIT_NOTE } from '../../lib/overheadBidSplit'
import type { OverheadSessionDetailLine } from '../../lib/overheadDailyLabor'
import type { BidHoursRow } from '../../lib/bids/bidHours'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

afterEach(() => cleanup())

const DAY = '2026-12-01'

const office: OverheadSessionDetailLine = {
  sessionId: 's1',
  workDate: DAY,
  userName: 'Dana Whitlock',
  bucket: 'office',
  hours: 8,
  laborUsd: 320,
  missingWage: false,
  jobLedgerId: 'office-job',
  bidId: null,
  notes: null,
  clockedInAt: '2026-12-01T14:00:00.000Z',
  clockedOutAt: '2026-12-01T22:00:00.000Z',
  approved: true,
  wageUsdPerHour: 40,
}

const split = (bidId: string, seconds: number): BidHoursRow => ({ kind: 'split', bidId, userId: 'u-dana', personId: null, personName: 'Dana Whitlock', workDate: DAY, seconds, basis: 'timed' })

describe('OverheadPeopleCellModal, office hours split onto bids', () => {
  it('draws each bid with its hours under bid labor, with the note, and counts no split as a punch', async () => {
    // Ten minutes on one bid would read as a stray punch if a split were a punch.
    const moved = moveSplitInLines([office], [split('b412', 12600), split('b398', 600)], new Map([['s1', 'u-dana']]))
    const table = buildOverheadPeopleTable({ labor: moved.lines, parts: [], endYmd: DAY, days: 7 })
    renderWithProviders(
      <OverheadPeopleCellModal table={table} person="Dana Whitlock" unattributed={false} column="bidLaborUsd" labor={moved.lines} parts={[]} onColumnChange={() => {}} onClose={() => {}} />,
    )
    await settle()
    expect(screen.getByText(OVERHEAD_BID_SPLIT_NOTE)).toBeTruthy()
    // 3 h 30 and 10 min, each as its own line of hours: a split has no clock in and out to draw.
    expect(screen.getByText(/3\.50 h/)).toBeTruthy()
    expect(screen.getByText(/0\.17 h/)).toBeTruthy()
    expect(screen.queryByText(/stray/)).toBeNull()
    expect(screen.queryByText(/punch/)).toBeNull()
    expect(screen.getByText(/1 day · 2 split onto bids/)).toBeTruthy()
    expect(screen.queryByText(/forgotten clock-out/)).toBeNull()
  })
})
