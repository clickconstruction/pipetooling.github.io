import { describe, expect, it } from 'vitest'
import { buildGcMarginReport } from './gcMarginReport'
import { inKindCostByJob, marginJobRows, marginJobsWithoutZz, marginReportParams, marginReportPath, type MarginLedgerJob } from './gcMarginRows'

// Every company, job and figure here is made up.

const COMPANY = 'company-1'

function ledgerJob(over: Partial<MarginLedgerJob> & Pick<MarginLedgerJob, 'id'>): MarginLedgerJob {
  return {
    hcp_number: null,
    click_number: null,
    job_name: 'Made-up job',
    customer_name: 'Made-up Builders',
    customer_id: COMPANY,
    gc_customer_id: null,
    status: 'working',
    revenue: null,
    payments_made: null,
    created_at: '2026-04-02T15:00:00Z',
    first_work_date: null,
    pct_complete: null,
    collections_at: null,
    uncollectible_at: null,
    invoices: [],
    payments: [],
    ...over,
  }
}

describe('the jobs as the kernel reads them', () => {
  it('reads the price, the two costs, what was paid and what went out on a bill', () => {
    const [row] = marginJobRows(
      [
        ledgerJob({
          id: 'a',
          hcp_number: '9001',
          status: 'billed',
          revenue: 6000,
          first_work_date: '2026-07-09',
          invoices: [
            { id: 'i1', status: 'paid', amount: 2000, billed_at: '2026-08-01T16:00:00Z', estimated_bill_date: null },
            { id: 'i2', status: 'billed', amount: 3000, billed_at: '2026-09-14T16:00:00Z', estimated_bill_date: null },
            { id: 'i3', status: 'ready_to_bill', amount: 1000, billed_at: null, estimated_bill_date: null },
          ],
          payments: [{ invoice_id: 'i1', amount: 2000, paid_on: '2026-08-20' }],
        }),
      ],
      COMPANY,
      new Map([['a', { subLabor: 2500, total: 4000 }]]),
      '2026-12-05',
    )
    expect(row).toMatchObject({ id: 'a', number: '9001', group: 'customer', price: 6000, subLabor: 2500, parts: 1500, paid: 2000, invoiced: 5000, firstWorkOn: '2026-07-09', firstBillOn: '2026-08-01', createdOn: '2026-04-02', openBillOn: '2026-09-14' })
  })

  it('puts a job that only names the company as its GC in the second group', () => {
    const rows = marginJobRows([ledgerJob({ id: 'a' }), ledgerJob({ id: 'b', customer_id: 'someone-else', gc_customer_id: COMPANY })], COMPANY, new Map(), '2026-12-05')
    expect(rows.map((r) => r.group)).toEqual(['customer', 'gc_only'])
  })

  it('counts no cost for a job the costs read has no row for', () => {
    const [row] = marginJobRows([ledgerJob({ id: 'a', revenue: 100 })], COMPANY, new Map(), '2026-12-05')
    expect(row).toMatchObject({ subLabor: 0, parts: 0, paid: 0, invoiced: 0, openBillOn: null, firstBillOn: null })
  })

  it('counts what a partner gave in kind with the job’s parts, as the Job window does', () => {
    const inKind = inKindCostByJob([
      { costJobId: 'a', amount: 250.1 },
      { costJobId: 'a', amount: 49.9 },
      // A line with no job is overhead: it is on no job's cost.
      { costJobId: null, amount: 900 },
    ])
    expect([...inKind]).toEqual([['a', 300]])
    const rows = marginJobRows(
      [ledgerJob({ id: 'a', revenue: 2000 }), ledgerJob({ id: 'b', revenue: 2000 })],
      COMPANY,
      new Map([
        ['a', { subLabor: 400, total: 1000 }],
        ['b', { subLabor: 400, total: 1000 }],
      ]),
      '2026-12-05',
      inKind,
    )
    expect(rows.map((r) => [r.subLabor, r.parts])).toEqual([
      [400, 900],
      [400, 600],
    ])
  })

  it('reads in collections and marked uncollectible off the job', () => {
    const rows = marginJobRows(
      [
        ledgerJob({ id: 'a', status: 'billed', collections_at: '2026-10-01T00:00:00Z' }),
        ledgerJob({ id: 'b', status: 'billed', collections_at: '2026-10-01T00:00:00Z', uncollectible_at: '2026-11-01T00:00:00Z' }),
        // A flag left on a job that is no longer billed is not in collections: the Pipeline's own rule.
        ledgerJob({ id: 'c', status: 'paid', collections_at: '2026-10-01T00:00:00Z' }),
      ],
      COMPANY,
      new Map(),
      '2026-12-05',
    )
    expect(rows.map((r) => [r.inCollections, r.uncollectible])).toEqual([
      [true, false],
      [true, true],
      [false, false],
    ])
  })

  it('feeds the kernel: a job with nothing paid lands in the unpaid jobs at our cost', () => {
    const rows = marginJobRows(
      [ledgerJob({ id: 'a', hcp_number: '9002', revenue: 4000, first_work_date: '2026-08-03', pct_complete: 90 })],
      COMPANY,
      new Map([['a', { subLabor: 1500, total: 2000 }]]),
      '2026-12-05',
    )
    const report = buildGcMarginReport({ jobs: rows, fromYmd: '2026-04-01' })
    expect(report.unpaid.lines[0]).toMatchObject({ number: '9002', unpaid: 4000, ourCost: 2000, standing: 'never_invoiced', pctComplete: 90 })
  })
})

describe('ZZ test jobs', () => {
  const jobs = [ledgerJob({ id: 'a' }), ledgerJob({ id: 'b', job_name: 'ZZ Test job' })]
  it('leave the report for a reader who does not show them', () => {
    expect(marginJobsWithoutZz(jobs, 'Made-up Builders', true).map((j) => j.id)).toEqual(['a'])
  })
  it('all leave when the company itself is a test company', () => {
    expect(marginJobsWithoutZz(jobs, 'ZZ Test Builders', true)).toEqual([])
  })
  it('stay for a dev who shows them', () => {
    expect(marginJobsWithoutZz(jobs, 'ZZ Test Builders', false).map((j) => j.id)).toEqual(['a', 'b'])
  })
})

describe("the page's address", () => {
  it('is the company with nothing after it when the day and the aim are the ones it opens at', () => {
    expect(marginReportPath('abc')).toBe('/customers/abc/margin-report')
    expect(marginReportPath('abc', { fromYmd: '2026-06-01', aimPct: 25 })).toBe('/customers/abc/margin-report?from=2026-06-01&aim=25')
  })
  it('reads the day and the aim back, and opens at its own start for anything else', () => {
    const d = { fromYmd: '2026-04-01', aimPct: 20 }
    expect(marginReportParams(new URLSearchParams(''), d)).toEqual({ fromYmd: '2026-04-01', aimPct: 20 })
    expect(marginReportParams(new URLSearchParams('from=2026-06-01&aim=17.5'), d)).toEqual({ fromYmd: '2026-06-01', aimPct: 17.5 })
    expect(marginReportParams(new URLSearchParams('from=all'), d)).toEqual({ fromYmd: null, aimPct: 20 })
    expect(marginReportParams(new URLSearchParams('from=June&aim=lots'), d)).toEqual({ fromYmd: '2026-04-01', aimPct: 20 })
    expect(marginReportParams(new URLSearchParams('aim=140'), d)).toEqual({ fromYmd: '2026-04-01', aimPct: 20 })
  })
})
