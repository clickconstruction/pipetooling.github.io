// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { BridgeOwedPanel } from './BridgeOwedPanel'
import { BridgeHoursPanel } from './BridgeHoursPanel'
import { buildOwedPanel } from '../../lib/bridge/owedPanel'
import { buildHoursPanel } from '../../lib/bridge/hoursPanel'
import { buildVectorGrid } from '../../lib/bridge/vectorDays'
import type { VectorSession } from '../../lib/bridge/vectors'

// The panels ask one thing of the screen: is it a phone. The tests answer for it.
let phoneViewport = false
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => phoneViewport }))

describe('BridgeOwedPanel', () => {
  it('keeps waiting sheets owed and separates them from today’s estimate', () => {
    const today = '2026-12-29'
    const empty = { total: 0, count: 0 }
    const panel = buildOwedPanel({
      todayYmd: today, cashUsd: null, ar: { ...empty, items: [] }, arCollections: empty, unbilled: empty,
      ap: {
        total: 375.5, supplyTotal: 25.5, payrollTotal: 0, upcomingTotal: 0, subLaborTotal: 350,
        items: [100, 250].map((amount, i) => ({ key: 'sublabor:' + i, amount, label: 'Cedar Tile', dateYmd: today, sublabel: null, address: null })),
        subPay: { 'sublabor:0': { ymd: today, estimated: true, reason: 'Ready' }, 'sublabor:1': { ymd: null, reason: 'On hold' } },
      },
      bills: [{ ymd: today, usd: 100, label: 'Sub labor owed' }, { ymd: today, usd: 25.5, label: 'Overdue supply bills', reserve: true }],
      noContractJobs: 0, noPctJobs: 0, pendingClosedHours: 0, unattributedNoncard: 0, dayLabel: (y) => y,
    })
    renderWithProviders(<BridgeOwedPanel panel={panel} onClose={() => {}} />)
    expect(screen.getByTestId('bridge-sector-subs').textContent).toContain('$350')
    expect(screen.getByTestId('bridge-forecast').querySelector('tr[data-sector=subs]')?.textContent).toContain('$100.00')
    expect(screen.getByText(/Next estimated payment/)).toBeTruthy()
    const reserved = screen.getByText(/Reserved today/)
    expect(reserved.textContent).toContain('$25.50')
    fireEvent.click(reserved)
    expect(screen.getByText('Overdue supply bills')).toBeTruthy()
    expect(screen.getByTestId('bridge-forecast').querySelector('tfoot')?.textContent).toContain('$125.50')
    const summary = screen.getByText(/Subcontractors without a pay date/)
    expect(summary.textContent).toContain('$250.00')
    fireEvent.click(summary)
    expect(screen.getByText('On hold')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Review in Jobs/ }).getAttribute('href')).toBe('/jobs?tab=subs&view=pay')
  })

  it('draws the two bar sets, the waterfall and the sources, and closes', () => {
    const panel = buildOwedPanel({
      todayYmd: '2026-10-10',
      cashUsd: 390,
      ar: { total: 190_000, count: 2, items: [{ amount: 86_000, dateYmd: '2026-10-01' }, { amount: 104_000, dateYmd: '2026-08-25' }] },
      arCollections: { total: 17_500, count: 4 },
      ap: { total: 251_000, supplyTotal: 118_000, payrollTotal: 48_000, subLaborTotal: 63_000, upcomingTotal: 22_000 },
      unbilled: { total: 233_000, count: 15 },
      bills: [{ ymd: '2026-10-10', usd: 17_090, label: 'supply' }],
      noContractJobs: 6,
      noPctJobs: 36,
      pendingClosedHours: 585,
      unattributedNoncard: 1151,
      dayLabel: (y) => y,
    })
    const onClose = vi.fn()
    renderWithProviders(<BridgeOwedPanel panel={panel} onClose={onClose} />)
    expect(screen.getByTestId('bridge-owed-aging').textContent).toContain('31–60 days')
    const table = screen.getByRole('table', { name: 'Payment forecast by sector' })
    expect(table.textContent).toContain('This week')
    expect(table.textContent).toContain('Next week')
    expect(table.querySelector('tr[data-sector=supply]')?.textContent).toContain('$17,090')
    expect(table.querySelector('tr[data-sector=payroll]')?.textContent).toContain('$0.00')
    expect(table.querySelector('tr[data-sector=subs]')?.textContent).toContain('$0.00')
    fireEvent.click(screen.getByRole('button', { name: '14 days' }))
    expect(table.textContent).toContain('Days 8–14')
    expect(screen.getByText('Total for 14 days').textContent).toContain('$17,090')
    fireEvent.click(screen.getByRole('button', { name: 'Pay weeks' }))
    expect(table.textContent).toContain('This week')
    expect(screen.queryByTestId('bridge-owed-waterfall')).toBeNull()
    expect(screen.getByTestId('bridge-sector-payroll').textContent).toContain('$70.0k')
    fireEvent.click(screen.getByTestId('bridge-sector-payroll'))
    expect(screen.getByText('Unpaid pay reports').textContent).toContain('$48,000')
    expect(screen.getByText('Estimated for work already done').textContent).toContain('$22,000')
    expect(screen.getByText('585 h')).toBeTruthy()
    fireEvent.click(screen.getByTestId('bridge-sector-subs'))
    expect(screen.queryByText('585 h')).toBeNull()
    expect(screen.getByText('Details unavailable.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /How it’s calculated/ }))
    expect(screen.getByTestId('bridge-owed-due').textContent).toContain('Next 7 days')
    expect(screen.getByTestId('bridge-owed-waterfall')).toBeTruthy()
    expect(screen.getByTestId('bridge-owed-late').textContent).toContain('Late: $104k on 1 invoice')
    expect(screen.getByRole('link', { name: 'Open Collections' }).getAttribute('href')).toBe('/jobs?tab=collections')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('BridgeHoursPanel', () => {
  it('draws the stack, the waterfall, the sources and the rule line', () => {
    const TODAY = '2026-10-10'
    const people = [{ userId: 'u1', name: 'Abraham', role: 'helpers', archived: false }]
    const wages = [{ userId: 'u1', fieldWage: 40, officeWage: null, isSalary: false }]
    const s = (workDate: string, hours: number, pending = false): VectorSession => ({ userId: 'u1', workDate, hours, jobId: 'j1', onBid: false, officeJob: false, approved: !pending, pending })
    const common = { zoom: 'weeks' as const, anchorYmd: TODAY, todayYmd: TODAY, people, wages, sessions: [s('2026-10-06', 10), s('2026-10-07', 12, true)], ratePerHourByJob: new Map([['j1', 100]]) }
    const panel = buildHoursPanel({ recorded: buildVectorGrid({ ...common, mode: 'recorded' }), approved: buildVectorGrid({ ...common, mode: 'approved' }), officeByWeek: new Map([['2026-10-04', 9]]), todayYmd: TODAY, pendingClosedHours: 12, pendingClosedSessions: 1, officeBidHours7d: 9, jobsWorked: 1, noContractJobs: 0, fieldEarnedPerHour: 100, thisWeekRecordedUsd: 1340, weekLabel: (w) => w })
    renderWithProviders(<BridgeHoursPanel panel={panel} onClose={() => {}} />)
    expect(screen.getByTestId('bridge-hours-stack')).toBeTruthy()
    expect(screen.getByTestId('bridge-hours-waterfall')).toBeTruthy()
    expect(screen.getByTestId('bridge-hours-rule').textContent).toContain('the page reads 10h')
    expect(screen.getAllByRole('link', { name: 'Approve' })[0]!.getAttribute('href')).toBe('/people?tab=hours&approvals=1')
  })
})

describe('the chart panels on a phone (v2.8279)', () => {
  const owed = () =>
    buildOwedPanel({
      todayYmd: '2026-10-10',
      cashUsd: 390,
      ar: { total: 190_000, count: 2, items: [{ amount: 86_000, dateYmd: '2026-10-01' }, { amount: 104_000, dateYmd: '2026-08-25' }] },
      arCollections: { total: 17_500, count: 4 },
      ap: { total: 251_000, supplyTotal: 118_000, payrollTotal: 48_000, subLaborTotal: 63_000, upcomingTotal: 22_000 },
      unbilled: { total: 233_000, count: 15 },
      bills: [{ ymd: '2026-10-10', usd: 17_090, label: 'supply' }],
      noContractJobs: 6,
      noPctJobs: 36,
      pendingClosedHours: 585,
      unattributedNoncard: 1151,
      dayLabel: (y) => y,
    })
  /** The words of a sources table, cell by cell, in the order they are drawn. */
  const cells = (testId: string) => Array.from(screen.getByTestId(testId).querySelectorAll(':scope > span > *, :scope > span:not([style*="contents"])')).map((el) => el.textContent)

  it('Money owed at a desk keeps its four-column sources table behind the explanation', () => {
    phoneViewport = false
    const { unmount } = renderWithProviders(<BridgeOwedPanel panel={owed()} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /How it’s calculated/ }))
    const table = screen.getByTestId('bridge-owed-sources')
    expect(table.style.gridTemplateColumns).toBe('90px minmax(0, 1.1fr) minmax(0, 1fr) auto')
    expect(table.getAttribute('data-stacked')).toBe('false')
    expect(table.textContent).toContain('what can be wrong')
    const row = cells('bridge-owed-sources')
    expect(row.slice(0, 4)).toEqual(['input', 'read from', 'what can be wrong', ''])
    expect(row[4]).toBe('owed to you')
    expect(row[7]).toBe('Open Billed')
    unmount()
  })

  it('Money owed on a phone is one column, and a source is its name with its door, then two lines', () => {
    phoneViewport = true
    try {
      const { unmount } = renderWithProviders(<BridgeOwedPanel panel={owed()} onClose={() => {}} />)
      const section = screen.getByTestId('bridge-owed-panel')
      fireEvent.click(screen.getByRole('button', { name: /How it’s calculated/ }))
      expect(section.querySelector<HTMLElement>('.owed-explanation')?.style.gridTemplateColumns).toBe('minmax(0, 1fr)')
      // No track of the panel keeps a fixed width a phone cannot give.
      expect(section.innerHTML).not.toContain('minmax(260px')
      expect(section.innerHTML).not.toContain('90px')
      const table = screen.getByTestId('bridge-owed-sources')
      expect(table.style.gridTemplateColumns).toBe('minmax(0, 1fr) auto')
      expect(table.getAttribute('data-stacked')).toBe('true')
      expect(table.textContent).not.toContain('what can be wrong')
      const row = cells('bridge-owed-sources')
      expect(row[0]).toBe('owed to you')
      expect(row[1]).toBe('Open Billed')
      // Every source and every door is still there.
      expect(screen.getByRole('link', { name: 'Open Collections' }).getAttribute('href')).toBe('/jobs?tab=collections')
      expect(screen.getAllByRole('link')).toHaveLength(owed().sources.length)
      unmount()
    } finally {
      phoneViewport = false
    }
  })

  it('Crew hours on a phone is cut the same way', () => {
    phoneViewport = true
    try {
      const TODAY = '2026-10-10'
      const people = [{ userId: 'u1', name: 'Abraham', role: 'helpers', archived: false }]
      const wages = [{ userId: 'u1', fieldWage: 40, officeWage: null, isSalary: false }]
      const s = (workDate: string, hours: number, pending = false): VectorSession => ({ userId: 'u1', workDate, hours, jobId: 'j1', onBid: false, officeJob: false, approved: !pending, pending })
      const common = { zoom: 'weeks' as const, anchorYmd: TODAY, todayYmd: TODAY, people, wages, sessions: [s('2026-10-06', 10), s('2026-10-07', 12, true)], ratePerHourByJob: new Map([['j1', 100]]) }
      const panel = buildHoursPanel({ recorded: buildVectorGrid({ ...common, mode: 'recorded' }), approved: buildVectorGrid({ ...common, mode: 'approved' }), officeByWeek: new Map([['2026-10-04', 9]]), todayYmd: TODAY, pendingClosedHours: 12, pendingClosedSessions: 1, officeBidHours7d: 9, jobsWorked: 1, noContractJobs: 0, fieldEarnedPerHour: 100, thisWeekRecordedUsd: 1340, weekLabel: (w) => w })
      renderWithProviders(<BridgeHoursPanel panel={panel} onClose={() => {}} />)
      const section = screen.getByTestId('bridge-hours-panel')
      expect(section.style.gridTemplateColumns).toBe('minmax(0, 1fr)')
      expect(section.innerHTML).not.toContain('minmax(260px')
      expect(screen.getByTestId('bridge-hours-sources').getAttribute('data-stacked')).toBe('true')
      expect(screen.getAllByRole('link', { name: 'Approve' })[0]!.getAttribute('href')).toBe('/people?tab=hours&approvals=1')
      expect(screen.getByTestId('bridge-hours-rule').textContent).toContain('the page reads 10h')
    } finally {
      phoneViewport = false
    }
  })
})
