import { describe, expect, it } from 'vitest'
import {
  aiTabs,
  canUseAiBoard,
  describeBid,
  onAiBoard,
  priority,
  orderRows,
} from './aiBoard'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

const open = {
  project_name: 'Example building',
  service_type_id: 'plumbing',
  twin_source_bid_id: null,
  adopted_into_bid_id: null,
  outcome: null,
  working_board_archived_at: null,
  bid_date_sent: null,
}
describe('AI Bid Board', () => {
  it('requires both Counts and Pricing access', () => {
    for (const role of [
      'dev',
      'master_technician',
      'estimator',
      'assistant',
      'controller',
    ])
      expect(canUseAiBoard(role)).toBe(true)
    for (const role of [
      null,
      undefined,
      'primary',
      'superintendent',
      'subcontractor',
      'unknown',
    ])
      expect(canUseAiBoard(role)).toBe(false)
    expect(new Set(aiTabs).size).toBe(10)
  })
  it('keeps open people bids for the current trade only', () => {
    expect(onAiBoard(open, 'plumbing')).toBe(true)
    expect(onAiBoard(open, 'electrical')).toBe(false)
    for (const extra of [
      { twin_source_bid_id: 't' },
      { adopted_into_bid_id: 'b' },
      { working_board_archived_at: '2026-01-02' },
      { bid_date_sent: '2026-03-20' },
      { outcome: 'won' },
      { outcome: 'lost' },
      { outcome: 'started_or_complete' },
      { project_name: 'ZZ Test Example' },
    ]) {
      expect(onAiBoard({ ...open, ...extra }, 'plumbing')).toBe(false)
    }
  })
  it('puts questions and pending reviews ahead of date groups', () => {
    const day = '2026-12-17'
    expect(priority(null, day, 1)).toBe(0)
    expect(priority(day, day, 0, 'waits')).toBe(0)
    expect(
      [day, '2026-12-18', '2026-12-11', null].map((d) => priority(d, day, 0)),
    ).toEqual([1, 2, 3, 4])
    const rows = [
      { group: 3, sortKey: '2026-11', name: 'a' },
      { group: 3, sortKey: '2026-12', name: 'b' },
      { group: 0, sortKey: '2027-01', name: 'c' },
    ]
    expect(rows.sort(orderRows).map((r) => r.name)).toEqual(['c', 'b', 'a'])
  })
  it('shows only recorded facts, leaving unavailable information unknown', () => {
    const b = {
      ...open,
      bid_number: 'B77',
      bid_value: 1500,
      reviewed_at: null,
    } as BidWithBuilder
    const row = describeBid(b, undefined, false, 0, null, '2026-12-17')
    expect(row.number).toBe('b77')
    expect(row.signals.pricing).toBe(true)
    expect(row.signals.counts).toBeUndefined()
    expect(row.signals['cover-letter']).toBeUndefined()
    expect(row.flow.loading).toBe(true)
  })
})
