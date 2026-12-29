import { describe, it, expect } from 'vitest'
import {
  activityDay,
  compareActivity,
  defaults,
  groupSites,
  matchesAge,
  mine,
  readFilters,
  reviewDue,
  shortcuts,
  statusOf,
  visible,
  type ReviewBid,
} from './bidVisibility'
import { canOpenBids } from './bidsTabAccess'
const today = '2026-12-29'
const bid: ReviewBid = {
  id: 'b',
  bid_number: '1',
  development_id: 'a',
  project_name: 'Lake',
  bid_date_sent: null,
  estimator_id: 'e',
  account_manager_id: null,
  outcome: null,
  working_board_archived_at: null,
  created_at: null,
  updated_at: '2026-11-29T16:00:00Z',
}
const parked = {
  ...bid,
  bid_review: { recipient: 'e', revisit: '2026-12-22', activity: '2026-01-01T15:00:00Z', stamp: bid.updated_at },
}
const archived = { ...parked, working_board_archived_at: '2026-12-25' }
describe('Bid visibility', () => {
  it('strict boundaries and two directions use company days', () => {
    const more = { ...defaults, direction: 'more' as const }
    expect(matchesAge(bid, more, today)).toBe(false)
    expect(matchesAge(bid, { ...more, direction: 'less' }, today)).toBe(false)
    expect(matchesAge({ ...bid, updated_at: '2026-11-29T02:00:00Z' }, more, today)).toBe(true)
    expect(matchesAge(parked, { ...more, amount: 9, unit: 'months' }, today)).toBe(true)
    expect(matchesAge(bid, { ...more, amount: 9, unit: 'months', direction: 'less' }, today)).toBe(true)
    expect(activityDay({ ...parked, updated_at: '2026-12-28T12:00:00Z' })).toBe('2026-12-28')
    expect(compareActivity(parked, bid, 'oldest')).toBeLessThan(0)
    expect(compareActivity(parked, bid, 'newest')).toBeGreaterThan(0)
  })
  it('preserves each bid, honors exclusions and keeps terminal outcomes', () => {
    expect(groupSites([bid, parked, archived])[0]?.[1]).toHaveLength(3)
    const f = { ...defaults, exclude: true, sites: ['a', 'b'] }
    expect(visible(bid, f, today)).toBe(false)
    expect(visible({ ...bid, outcome: 'won' }, f, today)).toBe(true)
    expect(visible(parked, defaults, today)).toBe(false)
    expect(visible(archived, { ...defaults, view: 'all' }, today)).toBe(true)
    expect(statusOf(archived)).toBe('archived')
    expect(statusOf({ ...parked, bid_date_sent: today })).toBe('other')
    expect(readFilters(JSON.stringify(f))).toEqual(f)
    expect(readFilters('oops')).toEqual(defaults)
  })
  it('clamps months and calculates quarter and year ends', () => {
    expect(shortcuts('2028-01-31').map((s) => s[1])).toEqual(['2028-02-29', '2028-03-31', '2028-04-30', '2028-03-31', '2028-12-31'])
  })
  it('reminds the chosen teammate and escalates after a week without reactivating', () => {
    expect(reviewDue(parked, today)).toBe(7)
    expect(mine(parked, '2026-12-21', 'e', false)).toBe(false)
    expect(mine(parked, '2026-12-22', 'e', false)).toBe(true)
    expect(mine(parked, '2026-12-28', 'm', true)).toBe(false)
    expect(mine(parked, today, 'm', true)).toBe(true)
    expect(mine(archived, today, 'm', true)).toBe(false)
    expect(statusOf(parked)).toBe('parked')
  })
  it.each([
    'dev',
    'master_technician',
    'estimator',
    'primary',
    'assistant',
    'controller',
    'superintendent',
    'helpers',
    'subcontractor',
  ])('offers reminders only for board roles (%s)', (role) => {
    expect(canOpenBids(role)).toBe(!['helpers', 'subcontractor'].includes(role))
  })
})
