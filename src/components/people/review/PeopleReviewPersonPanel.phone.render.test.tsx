// @vitest-environment jsdom
/**
 * People → Review on a phone (punch list #519): Jobs Worked, Reports Filed and the two task lists read as rows, a day
 * row's two windows get presses of their own, the shares window fits the screen and the verdict's two cards stand one
 * over the other. Hours and Pay keeps its three narrow columns. A desk draws what it drew. Made-up people and jobs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'

vi.mock('../../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
type Loaded = Awaited<ReturnType<typeof import('../../../lib/people/loadReviewPersonData').loadReviewPersonData>>
const calls: Array<{ resolve: (d: Loaded) => void }> = []
vi.mock('../../../lib/people/loadReviewPersonData', () => ({
  loadReviewPersonData: () => new Promise<Loaded>((resolve) => { calls.push({ resolve }) }),
}))

import { PeopleReviewPersonPanel } from './PeopleReviewPersonPanel'
import { PeopleReviewVerdictStrip } from './PeopleReviewVerdictStrip'
import { ReviewLaborBreakdownModal, type ReviewLaborBreakdownContext } from './ReviewLaborBreakdownModal'
import { EMPTY_REVIEW_OVERHEAD_RATES } from '../../../lib/people/loadReviewOverheadRates'
import { buildReviewVerdict } from '../../../lib/people/reviewRanked'
import type { ReviewLaborJob } from '../../../lib/people/reviewPersonTypes'
import { renderWithProviders, settle } from '../../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../../test/phoneWidth'

type Props = ComponentProps<typeof PeopleReviewPersonPanel>

const job: ReviewLaborJob = {
  source: 'labor', id: 'l-1', job_date: '2026-10-01', address: '1 Elm St', hoursInfo: '', job_number: '101', click_number: null,
  job_id: 'job-1', job_name: 'Elm St', service_type_id: null, hours: 8, laborCost: 400, driveCost: 0, partsCost: 0, totalBill: 1000,
  valueCreated: 500, pctComplete: 50, revenueBeforeOverhead: 100, allocatedTotalBill: 200, allocatedRevenueBeforeOverhead: 50,
  allocatedPartsCost: 0, subLaborCost: 0, totalLaborOnJob: 400, totalDriveCostOnJob: 0, totalJobHours: 8, userTotalHoursOnJob: 8,
  userTotalContributionToBill: 200, userTotalContributionToRevenue: 50, userTotalLaborOnJob: 400, userTotalDriveCostOnJob: 0,
}
const loaded: Loaded = {
  laborJobs: [job], crewJobs: [], allocatedRevenue: 200, allocatedProfit: 50, hours: [],
  reports: [{ id: 'r1', template_name: 'Daily report', job_display_name: '101 Elm St', created_at: '2026-10-01T15:00:00Z' }],
  tasks: [{ id: 't1', title: 'Stock the van', scheduled_date: '2026-10-01', completed_at: null }],
  outstandingTasks: [{ id: 't2', title: 'Order fittings', scheduled_date: '2026-10-05', completed_at: null }],
  laborByJobAndPerson: { 'job-1': [{ personName: 'Ann', hours: 8, laborCost: 400, subLaborCost: 0, crewLaborCost: 400 }] },
}
const props: Props = {
  selectedPersonName: 'Ann',
  hasSelection: true,
  roster: ['Ann'],
  payConfig: {},
  people: [],
  users: [],
  period: 'last_30_days',
  customRangeStart: '',
  customRangeEnd: '',
  onlyPaidInFull: false,
  reviewView: 'table',
  overheadRates: EMPTY_REVIEW_OVERHEAD_RATES,
  teamSummaryBreakdowns: [],
  getDaysInRange: () => ['2026-10-01'],
}

async function draw() {
  const view = renderWithProviders(<PeopleReviewPersonPanel {...props} />)
  await settle()
  await act(async () => { calls[0]!.resolve(loaded) })
  await settle()
  return view
}
const cells = (row: Element) =>
  Array.from(row.querySelectorAll(':scope > td')).map((td) => td.getAttribute('data-cell') ?? td.getAttribute('data-label') ?? '')

describe('People → Review on a phone', () => {
  beforeEach(() => { calls.length = 0 })
  afterEach(() => {
    cleanup()
    stubPhoneWidth(false)
  })

  it('Jobs Worked reads as rows, each figure under its column’s two names', async () => {
    stubPhoneWidth(true)
    const { container } = await draw()
    const table = container.querySelector('table[data-review-jobs]')!
    expect(table.hasAttribute('data-phone-stack')).toBe(true)
    expect(table.closest('[data-pay-window]')).toBeTruthy()
    const jobRow = table.querySelector('tbody > tr')!
    expect(cells(jobRow)).toEqual(['title', '', 'This labor / total job labor', 'This profit / net revenue', 'This revenue / value created', ''])
    // The job's name takes a line of its own, and the facts stand two to a line.
    const tds = jobRow.querySelectorAll<HTMLElement>(':scope > td')
    expect(tds[1]!.style.flex).toBe('1 1 100%')
    expect(tds[2]!.style.flex).toBe('1 1 40%')
    expect(cells(table.querySelector('tfoot > tr')!)).toEqual(['title', 'This labor / total job labor', 'This profit / net revenue', 'This revenue / value created', 'whole'])
  })

  it('a day row’s two windows are presses on a phone, and a press opens the window without unfolding the day', async () => {
    stubPhoneWidth(true)
    const { container } = await draw()
    const table = container.querySelector('table[data-review-jobs]')!
    fireEvent.click(table.querySelector('tbody > tr')!)
    const dayRow = table.querySelectorAll('tbody > tr')[1]!
    expect(cells(dayRow)).toEqual(['title', '', 'This labor / total job labor', 'This profit / net revenue', 'This revenue / value created', '', 'whole'])
    fireEvent.click(within(dayRow as HTMLElement).getByRole('button', { name: 'Labor by person' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Labor contributors' })).toBeTruthy()
    expect(dialog.hasAttribute('data-pay-window')).toBe(true)
    // The desk's 480 px floor is gone, so the window is as wide as the screen and no wider.
    expect(dialog.style.minWidth).toBe('0')
    expect(dialog.style.width).toBe('100%')
    // The press did not unfold the day's detail under it.
    expect(table.querySelectorAll('tbody > tr')).toHaveLength(2)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    fireEvent.click(within(dayRow as HTMLElement).getByRole('button', { name: 'Profit by person' }))
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Profit shares by person' })).toBeTruthy()
  })

  it('the day’s detail takes the row’s whole width', async () => {
    stubPhoneWidth(true)
    const { container } = await draw()
    const table = container.querySelector('table[data-review-jobs]')!
    fireEvent.click(table.querySelector('tbody > tr')!)
    fireEvent.click(table.querySelectorAll('tbody > tr')[1]!)
    expect(cells(table.querySelectorAll('tbody > tr')[2]!)).toEqual(['whole'])
  })

  it('a desk draws no presses, and its figures still open the window at its desk width', async () => {
    const { container } = await draw()
    const table = container.querySelector('table[data-review-jobs]')!
    fireEvent.click(table.querySelector('tbody > tr')!)
    const dayRow = table.querySelectorAll('tbody > tr')[1]!
    expect(dayRow.querySelectorAll(':scope > td')).toHaveLength(6)
    expect(screen.queryByRole('button', { name: 'Labor by person' })).toBeNull()
    expect(dayRow.querySelectorAll<HTMLElement>(':scope > td')[1]!.style.flex).toBe('')
    fireEvent.click(dayRow.querySelectorAll(':scope > td')[2]!)
    const dialog = screen.getByRole('dialog')
    expect(dialog.style.minWidth).toBe('480px')
    expect(screen.getByRole('link', { name: 'View' })).toBeTruthy()
  })

  it('Reports Filed and the two task lists read as rows, and Hours and Pay keeps its three columns', async () => {
    stubPhoneWidth(true)
    const { container } = await draw()
    const reports = container.querySelector('table[data-review-reports]')!
    expect(reports.hasAttribute('data-phone-stack')).toBe(true)
    expect(cells(reports.querySelector('tbody > tr')!)).toEqual(['title', 'Job', 'Created', 'whole'])
    expect(within(reports as HTMLElement).getByRole('link', { name: 'View the report' })).toBeTruthy()
    const done = container.querySelector('table[data-review-tasks-done]')!
    expect(done.hasAttribute('data-phone-stack')).toBe(true)
    const doneRow = done.querySelector('tbody > tr')!
    expect(cells(doneRow)).toEqual(['title', 'Scheduled', 'Completed'])
    // Nothing to say for a task not yet closed: a desk draws the dash, a phone draws no line.
    expect(doneRow.querySelectorAll(':scope > td')[2]!.hasAttribute('data-blank')).toBe(true)
    const open = container.querySelector('table[data-review-tasks-open]')!
    expect(cells(open.querySelector('tbody > tr')!)).toEqual(['title', 'Scheduled'])
    // Date, Hours and Pay fit 375 px side by side, and a month of days reads best under its head.
    const tables = Array.from(container.querySelectorAll('table'))
    expect(tables).toHaveLength(5)
    expect(tables.filter((t) => !t.hasAttribute('data-phone-stack'))).toHaveLength(1)
  })
})

const ctx: ReviewLaborBreakdownContext = {
  mode: 'profit', jobId: 'job-1', jobName: 'Elm St', jobAddress: '1 Elm St', jobNumberLabel: 'J101',
  totalLaborOnJob: 1000, revenueBeforeOverhead: 2000, userPersonName: 'Ann',
}
const shares = [
  { personName: 'Ann', hours: 10, laborCost: 600, subLaborCost: 0, crewLaborCost: 600 },
  { personName: 'Ben', hours: 0, laborCost: 400, subLaborCost: 400, crewLaborCost: 0 },
]

describe('the shares window on a phone', () => {
  afterEach(() => {
    cleanup()
    stubPhoneWidth(false)
  })

  it('profit: each person’s slice ends their line, with hours, labor and share named under them', () => {
    stubPhoneWidth(true)
    render(<ReviewLaborBreakdownModal ctx={ctx} rows={shares} onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog')
    const table = dialog.querySelector('table[data-review-shares]')!
    expect(table.hasAttribute('data-phone-stack')).toBe(true)
    const rows = table.querySelectorAll('tbody > tr')
    expect(cells(rows[0]!)).toEqual(['title', 'Hours', 'Labor', 'Share', 'end'])
    // No hours for a sub's line: nothing drawn for it on a phone.
    expect(rows[1]!.querySelectorAll(':scope > td')[1]!.hasAttribute('data-blank')).toBe(true)
    expect(cells(table.querySelector('tfoot > tr')!)).toEqual(['title', 'Hours', 'Labor', 'Share', 'end'])
    expect(dialog.parentElement!.style.paddingLeft).toBe('8px')
  })

  it('labor: the labor figure ends the line', () => {
    stubPhoneWidth(true)
    render(<ReviewLaborBreakdownModal ctx={{ ...ctx, mode: 'labor' }} rows={shares} onClose={vi.fn()} />)
    const table = screen.getByRole('dialog').querySelector('table[data-review-shares]')!
    expect(cells(table.querySelector('tbody > tr')!)).toEqual(['title', 'Hours', 'end', 'Share'])
  })
})

describe('the verdict strip', () => {
  afterEach(() => {
    cleanup()
    stubPhoneWidth(false)
  })
  const strip = () => <PeopleReviewVerdictStrip verdict={buildReviewVerdict([], null)} periodLabel="Last 30 days" priorLoading={false} ratesLoading={false} />

  it('stands its two cards one over the other on a phone', () => {
    stubPhoneWidth(true)
    const { container } = render(strip())
    expect(container.querySelector<HTMLElement>('.people-review-verdict')!.style.gridTemplateColumns).toBe('minmax(0, 1fr)')
  })

  it('keeps them side by side at a desk', () => {
    const { container } = render(strip())
    expect(container.querySelector<HTMLElement>('.people-review-verdict')!.style.gridTemplateColumns).toBe('minmax(220px, 1.3fr) minmax(0, 2.2fr)')
  })
})
