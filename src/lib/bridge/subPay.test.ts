import { describe, expect, it } from 'vitest'
import type { LaborJob } from '../../types/laborJob'
import { buildSheetStandingContext } from '../subWorkOrders/sheetStanding'
import type { WorkOrderRowLike } from '../subWorkOrders/workOrderCoverage'
import { subPayment } from './subPay'

const today = '2026-12-29'
const sheet: LaborJob = {
  id: 'sheet', assigned_to_name: 'Cedar Tile', address: '', job_number: '1234', job_ledger_id: 'job',
  labor_rate: null, job_date: null, created_at: null, stage: 'customer_pay',
}
const amounts = { totalCost: 500, balance: 375, paid: 100, backcharges: 25 }
function project(change: Partial<LaborJob>, run: string | null = 'Friday', statuses = ['billed'], agreement = true) {
  const context = buildSheetStandingContext({
    todayYmd: today,
    roster: [{ id: 'sub', name: 'Cedar Tile', kind: 'sub', accountRole: null }, { id: 'team', name: 'Rowan', kind: 'helper', accountRole: 'helpers' }],
    jobs: [{ id: 'job', hcp_number: '1234', job_name: '', job_address: '', invoices: statuses.map((status) => ({ status })) }],
    orders: agreement ? [{ status: 'accepted', labor_job_id: 'sheet', id: 'order' } as WorkOrderRowLike] : [],
    assigneesByJobId: new Map(),
  })
  return subPayment({ ...sheet, ...change }, amounts, context, run)
}

describe('Bridge sheet timing follows Jobs Pay', () => {
  it('keeps a paid customer or a reached date on the next run, including today', () => {
    expect(project({ payable_after: '2027-01-10' }, 'Friday', ['paid', 'draft'])).toEqual({ ymd: '2027-01-01', reason: 'Ready' })
    expect(project({ payable_after: today }, 'Tuesday')).toEqual({ ymd: today, reason: 'Ready' })
    expect(project({ job_ledger_id: null }, 'Friday', ['paid']).ymd).toBe('2027-01-01')
  })
  it('uses the first run on or after a queued date including the run day itself', () => {
    expect(project({ payable_after: '2027-01-02' })).toEqual({ ymd: '2027-01-08', reason: 'Queued' })
    expect(project({ payable_after: '2027-01-08' }).ymd).toBe('2027-01-08')
  })
  it('estimates the earliest eligible date when no run is set', () => {
    expect(project({}, null, ['paid'])).toEqual({ ymd: today, reason: 'Ready', estimated: true })
    expect(project({ payable_after: '2027-01-06' }, null)).toEqual({ ymd: '2027-01-06', reason: 'Queued', estimated: true })
    expect(project({ assigned_to_name: 'Rowan', stage: 'working' }, null, [], false)).toMatchObject({ ymd: today, reason: 'Ready' })
  })
  it('keeps held, unsigned, unfinished and waiting sheets undated even without a regular run', () => {
    expect(project({ pay_hold_reason: 'Review' }, null, ['paid'])).toEqual({ ymd: null, reason: 'On hold' })
    expect(project({}, null, ['paid'], false)).toEqual({ ymd: null, reason: 'No agreement' })
    expect(project({ stage: 'working' }, null, ['paid']).ymd).toBeNull()
    expect(project({ stage: 'walkthrough', payable_after: today }, null).ymd).toBeNull()
    expect(project({}, null, ['paid', 'billed'])).toEqual({ ymd: null, reason: 'Waiting on customer' })
  })
})
