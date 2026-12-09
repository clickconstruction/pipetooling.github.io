import { describe, expect, it } from 'vitest'
import { pickJobMadeFromEstimate, pickJobSourceEstimate } from './jobSourceEstimate'

const est = { id: 'e', doc_kind: 'estimate', created_at: '2026-11-01T15:00:00Z', estimate_number: 300 }
const co1 = { id: 'c1', doc_kind: 'change_order', created_at: '2026-11-10T15:00:00Z', estimate_number: 301 }
const co2 = { id: 'c2', doc_kind: 'change_order', created_at: '2026-12-01T15:00:00Z', estimate_number: 318 }

describe('pickJobSourceEstimate', () => {
  it('is null when no estimate points at the job', () => {
    expect(pickJobSourceEstimate([])).toBeNull()
    expect(pickJobSourceEstimate(null)).toBeNull()
  })

  it('is the one row of a job with one', () => {
    expect(pickJobSourceEstimate([est])?.id).toBe('e')
  })

  it('is the estimate, not a change order put on the job afterwards, in any order the rows come', () => {
    expect(pickJobSourceEstimate([co2, est, co1])?.id).toBe('e')
    expect(pickJobSourceEstimate([est, co1])?.id).toBe('e')
  })

  it('is the estimate even when a change order was written before it', () => {
    const late = { ...est, created_at: '2026-12-05T15:00:00Z' }
    expect(pickJobSourceEstimate([co1, late])?.id).toBe('e')
  })

  it('is the oldest change order on a job that has change orders alone', () => {
    expect(pickJobSourceEstimate([co2, co1])?.id).toBe('c1')
  })

  it('is the oldest of two estimates, and the lower number breaks a tie', () => {
    const second = { id: 'e2', doc_kind: 'estimate', created_at: '2026-11-01T15:00:00Z', estimate_number: 299 }
    expect(pickJobSourceEstimate([est, second])?.id).toBe('e2')
  })

  it('reads a row with no kind as an estimate', () => {
    expect(pickJobSourceEstimate([co1, { id: 'old', created_at: '2026-12-02T15:00:00Z' }])?.id).toBe('old')
  })
})

describe('pickJobMadeFromEstimate (finding 1079: the banner named a change order as the source estimate)', () => {
  it('is null on a job with change orders alone: it was made from no estimate', () => {
    expect(pickJobMadeFromEstimate([co2, co1])).toBeNull()
    expect(pickJobMadeFromEstimate([co1])).toBeNull()
  })

  it('is null when no estimate points at the job', () => {
    expect(pickJobMadeFromEstimate([])).toBeNull()
    expect(pickJobMadeFromEstimate(null)).toBeNull()
    expect(pickJobMadeFromEstimate(undefined)).toBeNull()
  })

  it('is the estimate, in any order the rows come, and the oldest of two', () => {
    expect(pickJobMadeFromEstimate([co2, est, co1])?.id).toBe('e')
    const second = { id: 'e2', doc_kind: 'estimate', created_at: '2026-10-01T15:00:00Z', estimate_number: 280 }
    expect(pickJobMadeFromEstimate([co1, est, second])?.id).toBe('e2')
  })

  it('reads a row with no kind as an estimate', () => {
    expect(pickJobMadeFromEstimate([co1, { id: 'old', created_at: '2026-12-02T15:00:00Z' }])?.id).toBe('old')
  })

  it('never answers a change order, whatever the rows', () => {
    for (const rows of [[co1], [co1, co2], [co2, est], [est]]) expect(pickJobMadeFromEstimate(rows)?.doc_kind).not.toBe('change_order')
  })
})
