// @vitest-environment jsdom
/**
 * Render smoke for a GC's margin report (punch list #485): the page at `/customers/:id/margin-report`. One read
 * hands over the company's jobs, the costs hook hands over what each cost, and the kernel's figures are drawn.
 * Every company, job and figure here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { installDomShims, renderWithProviders } from '../test/renderSmokeMocks'
import type { MarginLedgerJob } from '../lib/gcMargin/gcMarginRows'
import { MarginReportPress } from '../components/gcMargin/MarginReportPress'

const COMPANY = '11111111-2222-4333-8444-555555555555'

const { auth, io, costs } = vi.hoisted(() => ({
  auth: { role: 'dev' as string },
  io: { fetchGcMarginJobs: vi.fn(), fetchGcChoices: vi.fn(), fetchInKindCostByJob: vi.fn(), fetchGcMarginCrew: vi.fn(), fetchGcMarginBids: vi.fn() },
  costs: { read: undefined as unknown, attempts: [] as number[], readFor: null as null | ((attempt: number) => unknown) },
}))

vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  const useAuth = () => makeUseAuthValue({ role: auth.role })
  return { useAuth, useOptionalAuth: useAuth }
})
vi.mock('../lib/gcMargin/fetchGcMarginJobs', () => ({ fetchGcMarginJobs: io.fetchGcMarginJobs, fetchGcChoices: io.fetchGcChoices, fetchInKindCostByJob: io.fetchInKindCostByJob }))
vi.mock('../lib/gcMargin/fetchGcMarginCrew', () => ({ fetchGcMarginCrew: io.fetchGcMarginCrew, fetchGcMarginBids: io.fetchGcMarginBids }))
vi.mock('../hooks/useSiteCosts', () => ({
  useSiteCosts: (ids: string[], enabled: boolean, attempt = 0) => {
    if (!enabled || !ids.length) return undefined
    costs.attempts.push(attempt)
    return costs.readFor ? costs.readFor(attempt) : costs.read
  },
}))

installDomShims()

import GcMarginReport from './GcMarginReport'

function job(over: Partial<MarginLedgerJob> & Pick<MarginLedgerJob, 'id' | 'hcp_number'>): MarginLedgerJob {
  return {
    click_number: null,
    job_name: 'Made-up job',
    customer_name: 'Made-up Builders',
    customer_id: COMPANY,
    gc_customer_id: null,
    status: 'paid',
    revenue: 0,
    payments_made: 0,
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

const paid = (id: string, amount: number) => ({ invoices: [{ id, status: 'paid', amount, billed_at: '2026-06-20T16:00:00Z', estimated_bill_date: null }], payments: [{ invoice_id: id, amount, paid_on: '2026-07-01' }] })

// The five jobs of the card's mock-up: 100,000 of price, 70,000 of cost, two jobs with nothing paid.
const JOBS: MarginLedgerJob[] = [
  job({ id: 'j1', hcp_number: '9101', revenue: 40000, first_work_date: '2026-04-06', ...paid('i1', 40000) }),
  job({ id: 'j2', hcp_number: '9102', revenue: 30000, first_work_date: '2026-05-18', ...paid('i2', 30000) }),
  job({ id: 'j3', hcp_number: '9103', revenue: 20000, first_work_date: '2026-06-02', customer_id: 'someone-else', gc_customer_id: COMPANY, ...paid('i3', 20000) }),
  job({ id: 'j4', hcp_number: '9104', revenue: 6000, first_work_date: '2026-07-09', status: 'billed', invoices: [{ id: 'i4', status: 'billed', amount: 6000, billed_at: '2026-09-14T16:00:00Z', estimated_bill_date: null }] }),
  job({ id: 'j5', hcp_number: '9105', revenue: 4000, status: 'working', pct_complete: 90, customer_id: 'someone-else', gc_customer_id: COMPANY, created_at: '2026-08-03T15:00:00Z' }),
]

const COSTS = new Map([
  ['j1', { subLabor: 16000, total: 28000 }],
  ['j2', { subLabor: 12000, total: 21000 }],
  ['j3', { subLabor: 8000, total: 15000 }],
  ['j4', { subLabor: 2500, total: 4000 }],
  ['j5', { subLabor: 1500, total: 2000 }],
])

function open(search = '') {
  return renderWithProviders(
    <Routes>
      <Route path="/customers/:id/margin-report" element={<GcMarginReport />} />
      <Route path="/dashboard" element={<div data-testid="dashboard">Dashboard</div>} />
    </Routes>,
    { route: `/customers/${COMPANY}/margin-report${search}` },
  )
}

beforeEach(() => {
  auth.role = 'dev'
  costs.read = { state: 'read', byJobId: COSTS }
  costs.attempts = []
  costs.readFor = null
  io.fetchGcMarginJobs.mockReset().mockResolvedValue({ company: { id: COMPANY, name: 'Made-up Builders' }, jobs: JOBS })
  io.fetchInKindCostByJob.mockReset().mockResolvedValue(new Map())
  // An account that does not read pay, unless a test says otherwise: no wage is counted.
  io.fetchGcMarginCrew.mockReset().mockResolvedValue({ payAccess: false })
  io.fetchGcMarginBids.mockReset().mockResolvedValue({ payAccess: false })
  io.fetchGcChoices.mockReset().mockResolvedValue([{ id: COMPANY, name: 'Made-up Builders' }, { id: '99999999-2222-4333-8444-555555555555', name: 'Made-up Homes' }])
})

describe('a GC’s margin report', () => {
  it('puts the two margins first, then the jobs in their two groups', async () => {
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    // No bidding is read yet: 30,000 of profit less 6,000 of cost on the unpaid jobs is 24.0%, less 10,000 is 20.0%.
    expect(screen.getByTestId('gmr-at-cost').textContent).toBe('24.0%')
    expect(screen.getByTestId('gmr-in-full').textContent).toBe('20.0%')
    expect(screen.getByTestId('gmr-lead').textContent).toBe('Our margin on this GC’s work is 24.0%, or 20.0% if the unpaid money is counted in full. Both meet the 20% we aim for.'.replace('’', "'"))
    const summary = within(screen.getByTestId('gmr-summary'))
    expect(summary.getByText('2 jobs with nothing paid')).toBeTruthy()
    expect(summary.getByText(/Your account does not read pay, so the cost of bidding their work is not on this page/)).toBeTruthy()
    const ledger = within(screen.getByTestId('gmr-ledger'))
    expect(ledger.getByText('This company is the customer, 3 jobs')).toBeTruthy()
    expect(ledger.getByText('This company is the GC only, 2 jobs')).toBeTruthy()
    expect(within(screen.getByTestId('gmr-job-j4')).getByText('Sep 14, 2026')).toBeTruthy()
    expect(within(screen.getByTestId('gmr-job-j4')).getByText('Bill open')).toBeTruthy()
    expect(summary.getByText('Bill open since Sep 14, 2026')).toBeTruthy()
    // Nobody clocked on the last job, so its start is the day it was added, and the ledger marks it.
    expect(within(screen.getByTestId('gmr-job-j5')).getByText('day added')).toBeTruthy()
    expect(within(screen.getByTestId('gmr-job-j5')).getByText('Never invoiced, 90% complete')).toBeTruthy()
  })

  it('counts jobs from the day in the address, and says how many it left off', async () => {
    open('?from=2026-06-01&aim=25')
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    const summary = screen.getByTestId('gmr-summary')
    expect(summary.textContent).toContain('All 3 jobs started on or after Jun 1, 2026.')
    expect(summary.textContent).toContain('2 jobs started before it and are left off.')
    expect(summary.textContent).toContain('A 25% margin would leave')
    // Finding 1074: the amount under the aim's figure reads with its dollar sign, the cents smaller.
    const short = /short by (\S+)/.exec(summary.textContent ?? '')
    expect(short?.[1]).toMatch(/^\$[\d,]+\.\d{2}$/)
    expect(summary.textContent).not.toMatch(/short by \d/)
  })

  it('offers to count every job when none started on or after the day', async () => {
    open('?from=2027-01-01')
    await waitFor(() => expect(screen.getByTestId('gmr-empty')).toBeTruthy())
    expect(screen.getByTestId('gmr-empty').textContent).toContain('5 jobs started before it.')
    fireEvent.click(screen.getByText('Count every job'))
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    expect(screen.getByTestId('gmr-summary').textContent).toContain('All 5 of their jobs.')
  })

  it('counts what a partner gave in kind on a job with that job’s parts', async () => {
    // 5,000 given in kind on the first job: 25,000 of profit less 6,000 is 19.0%, less 10,000 is 15.0%.
    io.fetchInKindCostByJob.mockResolvedValue(new Map([['j1', 5000]]))
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    expect(io.fetchInKindCostByJob).toHaveBeenCalledWith(['j1', 'j2', 'j3', 'j4', 'j5'])
    expect(screen.getByTestId('gmr-at-cost').textContent).toBe('19.0%')
    expect(screen.getByTestId('gmr-in-full').textContent).toBe('15.0%')
    // The job's parts were 12,000, and read 17,000 with what was given.
    expect(screen.getByTestId('gmr-job-j1').textContent).toContain('$17,000')
    expect(screen.getByTestId('gmr-job-j2').textContent).not.toContain('$17,000')
  })

  it('draws no margin when what was given in kind does not read', async () => {
    io.fetchInKindCostByJob.mockRejectedValue(new Error('the in-kind read did not finish'))
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-costs-failed')).toBeTruthy())
    expect(screen.getByTestId('gmr-costs-failed').textContent).toContain('the in-kind read did not finish')
    expect(screen.queryByTestId('gmr-summary')).toBeNull()
  })

  it('takes our crew’s wages off both margins as their own line, with the old figure beside the new one', async () => {
    const crew = (hours: number, wages: number) => ({ hours, wages, hoursAtTodaysWage: 0, hoursNoPay: 0 })
    io.fetchGcMarginCrew.mockResolvedValue({ payAccess: true, byJob: new Map([['j1', crew(60, 1500)], ['j2', crew(40, 1000)], ['j3', crew(30, 750)], ['j4', crew(20, 500)], ['j5', { ...crew(10, 250), hoursAtTodaysWage: 10 }]]) })
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    // 30,000 of profit less 4,000 of wages: 20.0% and 16.0%, where they read 24.0% and 20.0% before.
    expect(screen.getByTestId('gmr-at-cost').textContent).toBe('20.0%')
    expect(screen.getByTestId('gmr-in-full').textContent).toBe('16.0%')
    expect(screen.getByTestId('gmr-before-crew').textContent).toBe('Both count our crew’s wages on the jobs. Before the wages were counted they read 24.0% and 20.0%.'.replace('’', "'"))
    expect(screen.getByTestId('gmr-crew-row').textContent).toContain('160.0 clocked hours at the pay of the day')
    expect(screen.getByTestId('gmr-crew-row').textContent).toContain('$4,000')
    expect(screen.getByTestId('gmr-before-crew-row').textContent).toContain('24.0%')
    // The table by job, and the hours no pay report prices yet.
    expect(screen.getByTestId('gmr-crew-j1').textContent).toContain('$10,500')
    expect(screen.getByTestId('gmr-crew-gap').textContent).toContain('10.0 of the hours are on no pay report yet')
    // The ledger gains the wages and what is left after them.
    expect(screen.getByTestId('gmr-job-j2').textContent).toContain('40.0 h')
    expect(screen.getByTestId('gmr-job-j2').textContent).toContain('$8,000')
    // With those two columns on the sheet the open bill's own column gives way, and the words carry its day.
    expect(within(screen.getByTestId('gmr-ledger')).queryByText('Open bill')).toBeNull()
    expect(within(screen.getByTestId('gmr-job-j4')).getByText('Bill open since Sep 14, 2026')).toBeTruthy()
    expect(screen.queryByTestId('gmr-crew-left-out')).toBeNull()
  })

  it('takes the cost of bidding off both margins, the stretch marked as an estimate beside the measured wages', async () => {
    const bid = (id: string, over: Record<string, unknown> = {}) => ({ id, project_name: 'Made-up bid', outcome: null, bid_date_sent: '2026-05-01', created_at: '2026-04-20T15:00:00Z', trade: 'Plumbing', ...over })
    const crew = (hours: number, wages: number) => ({ hours, wages, hoursAtTodaysWage: 0, hoursNoPay: 0 })
    io.fetchGcMarginBids.mockResolvedValue({
      payAccess: true,
      // Four bids count, one with hours: 10 hours and 250 of wages, stretched to 1,000. The fifth was sent before April.
      bids: [bid('b1', { outcome: 'won' }), bid('b2', { outcome: 'lost' }), bid('b3'), bid('b4', { trade: 'Electrical' }), bid('b5', { bid_date_sent: '2026-02-01' })],
      byBid: new Map([['b1', crew(10, 250)], ['b5', crew(40, 1000)]]),
    })
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    // 30,000 less 6,000 less the 1,000 estimate is 23.0%, and less 10,000 it is 19.0%.
    expect(screen.getByTestId('gmr-at-cost').textContent).toBe('23.0%')
    expect(screen.getByTestId('gmr-in-full').textContent).toBe('19.0%')
    expect(screen.getByTestId('gmr-bidding-row').textContent).toContain('Bidding all 4 of their bids, an estimate')
    // Keep both tables and the complete estimate explanation under their heading on paper.
    const bidding = screen.getByRole('heading', { name: 'Bidding their work' }).closest('.gmr-bidding')
    expect(bidding?.querySelectorAll('table')).toHaveLength(2)
    expect(bidding?.textContent).toContain('The app holds time on 1 of the 4 bids.')
    expect(bidding?.textContent).toContain('the estimate used above.')
    const printRules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule && rule.conditionText === 'print')
      .flatMap((rule) => Array.from(rule.cssRules))
    expect(printRules.some((rule) => rule instanceof CSSStyleRule && rule.selectorText === '.gmr-bidding' && rule.style.getPropertyValue('break-inside') === 'avoid')).toBe(true)
    expect(screen.queryByTestId('gmr-bidding-not-read')).toBeNull()
  })

  it('says so when the company has no bid from that day on', async () => {
    io.fetchGcMarginBids.mockResolvedValue({ payAccess: true, bids: [], byBid: new Map() })
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    expect(screen.getByTestId('gmr-no-bids')).toBeTruthy()
    expect(screen.queryByTestId('gmr-bidding-row')).toBeNull()
    expect(screen.getByTestId('gmr-at-cost').textContent).toBe('24.0%')
  })

  it('draws no margin when the cost of bidding does not read', async () => {
    io.fetchGcMarginBids.mockRejectedValue(new Error('the bids read did not finish'))
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-costs-failed')).toBeTruthy())
    expect(screen.getByTestId('gmr-costs-failed').textContent).toContain('the bids read did not finish')
    expect(screen.queryByTestId('gmr-summary')).toBeNull()
  })

  it('counts no wage for an account that does not read pay, and says why', async () => {
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    expect(screen.queryByTestId('gmr-crew-row')).toBeNull()
    expect(screen.queryByTestId('gmr-crew')).toBeNull()
    expect(screen.getByTestId('gmr-crew-left-out').textContent).toContain('Your account does not read pay')
  })

  it('draws no margin when our crew’s wages do not read', async () => {
    io.fetchGcMarginCrew.mockRejectedValue(new Error('the pay read did not finish'))
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-costs-failed')).toBeTruthy())
    expect(screen.getByTestId('gmr-costs-failed').textContent).toContain('the pay read did not finish')
    expect(screen.queryByTestId('gmr-summary')).toBeNull()
  })

  it('prints from its one press', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-print')).toBeTruthy())
    fireEvent.click(screen.getByTestId('gmr-print'))
    expect(print).toHaveBeenCalledTimes(1)
    print.mockRestore()
  })

  it('draws no margin from costs that did not read', async () => {
    costs.read = { state: 'failed', reason: 'the read did not finish' }
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-costs-failed')).toBeTruthy())
    expect(screen.getByTestId('gmr-costs-failed').textContent).toContain('the read did not finish')
    expect(screen.queryByTestId('gmr-summary')).toBeNull()
  })

  it('says a stolen sign-in lock in plain words with one full stop, and Retry reads the costs again (finding 951)', async () => {
    const LOCK_WORDS = 'The app was busy renewing your sign-in, so this did not load. Try again.'
    const failed = { state: 'failed', reason: LOCK_WORDS, failure: { kind: 'unknown', message: LOCK_WORDS, neverSent: true } }
    costs.readFor = (attempt) => (attempt === 0 ? failed : { state: 'read', byJobId: COSTS })
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-costs-failed')).toBeTruthy())
    const line = screen.getByTestId('gmr-costs-failed')
    expect(line.textContent).toContain(LOCK_WORDS)
    expect(line.textContent).not.toContain('..')
    expect(line.textContent).not.toContain('Load the page again')
    expect(line.textContent).toContain('A margin is never drawn from a cost that did not read.')
    const inKindReads = io.fetchInKindCostByJob.mock.calls.length
    fireEvent.click(within(line).getByRole('button', { name: 'Retry' }))
    // Both cost reads run again, and the report draws from them.
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
    expect(costs.attempts).toContain(1)
    expect(io.fetchInKindCostByJob.mock.calls.length).toBeGreaterThan(inKindReads)
    expect(screen.queryByTestId('gmr-costs-failed')).toBeNull()
  })

  it('offers no Retry for a cost failure the retry panel offers none for', async () => {
    costs.read = { state: 'failed', reason: 'the read did not finish' }
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-costs-failed')).toBeTruthy())
    const line = screen.getByTestId('gmr-costs-failed')
    expect(line.textContent).toContain('The jobs’ costs did not read: the read did not finish.')
    expect(within(line).queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('says why when the jobs do not read', async () => {
    io.fetchGcMarginJobs.mockRejectedValue(new Error('That company is not in the app, or you cannot open it.'))
    open()
    await waitFor(() => expect(screen.getByText(/That company is not in the app/)).toBeTruthy())
    expect(screen.queryByTestId('gmr-summary')).toBeNull()
  })

  it('keeps a way back to the customer when the report did not read, and names the company once it is known', async () => {
    io.fetchGcMarginJobs.mockRejectedValue(new Error('That company is not in the app, or you cannot open it.'))
    const first = open()
    await waitFor(() => expect(screen.getByText(/That company is not in the app/)).toBeTruthy())
    const back = screen.getByTestId('gmr-wait-back')
    expect(back.getAttribute('href')).toBe(`/customers/${COMPANY}`)
    expect(back.textContent).toBe('← Back to the customer')
    first.unmount()
    // The jobs read and a cost did not: the company's name is known, so the link says it.
    io.fetchGcMarginJobs.mockResolvedValue({ company: { id: COMPANY, name: 'Made-up Builders' }, jobs: JOBS })
    costs.read = { state: 'failed', reason: 'the read did not finish' }
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-wait-back').textContent).toBe('← Made-up Builders'))
  })

  it('is the owner’s and a dev’s alone: anyone else is sent to the Dashboard and nothing is read', async () => {
    for (const role of ['controller', 'assistant', 'estimator', 'superintendent']) {
      auth.role = role
      io.fetchGcMarginJobs.mockClear()
      const { unmount } = open()
      await waitFor(() => expect(screen.getByTestId('dashboard')).toBeTruthy())
      expect(io.fetchGcMarginJobs).not.toHaveBeenCalled()
      unmount()
    }
    auth.role = 'master_technician'
    open()
    await waitFor(() => expect(screen.getByTestId('gmr-summary')).toBeTruthy())
  })
})

describe('the Margin report press', () => {
  it('leads to the company’s report for the owner and a dev', () => {
    renderWithProviders(<MarginReportPress companyId={COMPANY} role="master_technician" />)
    expect(screen.getByTestId('margin-report-press').getAttribute('href')).toBe(`/customers/${COMPANY}/margin-report`)
  })
  it('draws nothing for anyone else', () => {
    for (const role of ['controller', 'assistant', 'estimator', null]) {
      const { unmount } = renderWithProviders(<MarginReportPress companyId={COMPANY} role={role} />)
      expect(screen.queryByTestId('margin-report-press')).toBeNull()
      unmount()
    }
  })
})
