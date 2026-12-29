import { describe, expect, it } from 'vitest'
import { permitComparisons, plumbingShare } from './bidPermitComparison'
import { permitAnswerKey, type PermitAnswers } from './bidPermitAnswers'
import type { SitePermitRow } from './bidSitePanel'

const city = 'San Antonio'
const bid = { id: 'b', project_name: 'Marigold Center', bid_number: '42', address: '100 Mill St Suite 7, San Antonio, TX', bid_date_sent: '2026-09-18', outcome: null, service_type_id: 'p' }
const row: SitePermitRow = {
  id: 'a', kind: 'building', permit_type: 'Commercial', permit_number: 'A', stage: 'applied', address: '100 MILL ST STE 7',
  work_type: 'New building', project_name: 'Marigold Center', declared_value: 500000, submitted_on: '2026-09-11', issued_on: null,
  area_sf: null, builder_key: null, contact: null,
}
const run = (rows: SitePermitRow[], answers: PermitAnswers | null = new Map(), trade: string | null = 'p') =>
  permitComparisons([bid], trade, [city], new Map([[city, rows]]), answers).get('b')
const key = permitAnswerKey('b', { city, ...row })
const other = { ...row, id: 'b', permit_number: 'B', declared_value: 200000 }

describe('plumbing bid against one building permit', () => {
  it('uses the actual numerator and leaves references for unpriced bids', () => {
    expect(plumbingShare(20550, 500000)).toEqual({ share: '4.11%', references: [{ rate: 3, dollars: 15000 }, { rate: 4, dollars: 20000 }, { rate: 5, dollars: 25000 }] })
    expect(plumbingShare(1, 500000)?.share).toBe('<0.01%')
    expect(plumbingShare(600000, 500000)?.share).toBe('120.00%')
    for (const v of [0, -1, NaN, Infinity]) {
      expect(plumbingShare(v, 100)?.share).toBeNull()
      expect(plumbingShare(100, v)).toBeNull()
    }
  })
  it('uses the issued version once and labels a suggestion', () => {
    expect(run([row, { ...row, stage: 'issued', issued_on: '2026-09-20', declared_value: 450000 }])).toMatchObject({ declared: 450000, confirmed: false })
  })
  it('withholds ambiguous and rejected matches and respects a confirmation', () => {
    expect(run([row, other])).toBeNull()
    expect(run([row], null)).toBeNull()
    expect(run([row], new Map([[key, { answer: 'not_this_job', at: '', by: '' }]]))).toBeNull()
    expect(run([row, other], new Map([[key, { answer: 'this_job', at: '', by: '' }]]))).toMatchObject({ declared: 500000, confirmed: true })
  })
  it('excludes trades, missing values, unrelated projects, suites, and stale work', () => {
    expect(run([row], new Map(), 'other')).toBeUndefined()
    expect(run([row], new Map(), null)).toBeUndefined()
    for (const patch of [{ address: '100 MILL ST STE 8' }, { kind: 'plumbing' }, { stage: 'withdrawn' }, { work_type: 'Site work' }, { declared_value: null }, { declared_value: 0 }, { project_name: 'Peony Suites' }, { submitted_on: '2023-09-01' }]) {
      expect(run([{ ...row, ...patch }]), JSON.stringify(patch)).toBeNull()
    }
  })
})
