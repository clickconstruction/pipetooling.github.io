// @vitest-environment jsdom
/**
 * People → Review → Scores on a phone (punch list #519): the five drill-down tables read as rows, each under its
 * name, since a phone draws no header row and the first column's head was the table's name. Made-up jobs, bids,
 * people and dollars.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { buildHurdle } from '../../lib/scorecard/hurdle'
import { buildFieldScore } from '../../lib/scorecard/fieldScore'
import { buildEstimatorScore, type EstimatorBidInput } from '../../lib/scorecard/estimatorScore'
import type { ScorecardRead } from '../../lib/scorecard/loadScorecard'

let read: ScorecardRead | null = null
vi.mock('../../hooks/useScorecard', () => ({ useScorecard: () => ({ read, source: 'server', loading: false, error: null, reload: vi.fn() }) }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'dev', user: { id: 'dev' }, profileName: 'Dev' }) }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { PeopleScoresTab } from './PeopleScoresTab'

const hurdle = buildHurdle({ overheadUsd: 22_000, paidFieldHours: 1_000, windowDays: 56, setting: { targetProfitPerHourUsd: 25 } })
const bid = (over: Partial<EstimatorBidInput> & { bidId: string }): EstimatorBidInput => ({
  bidNumber: over.bidId.replace('b', ''),
  projectName: 'A project',
  customerName: 'Ridgeway Builders',
  estimatorName: 'Robin',
  accountManagerName: 'Kim',
  outcome: 'won',
  outcomeYmd: '2026-11-01',
  sentYmd: '2026-10-01',
  pricedRevenueUsd: 100_000,
  pricedCostUsd: 60_000,
  pricedUncostedUsd: 0,
  labor: { usable: true, rowsWithHours: 30, rowsTotal: 30, rateSet: true },
  awardedHours: 400,
  job: null,
  ...over,
})

function sample(): ScorecardRead {
  const field = buildFieldScore({
    burden: 1.2,
    hurdle,
    jobs: [
      { jobId: 'j1', label: '1007 Sample Works', status: 'working', paidHours: 520, laborUsdRaw: 14_000, earnedUsd: 90_000, materialsUsd: 56_000, subUsd: 8_500, totalBillUsd: 400_000 },
      { jobId: 'j2', label: '1091 Made Up Stations', status: 'working', paidHours: 139, laborUsdRaw: 4_100, earnedUsd: null, materialsUsd: 4_800, subUsd: 4_000, totalBillUsd: null },
    ],
  })
  const estimator = buildEstimatorScore({
    hurdle,
    fromYmd: '2026-09-21',
    toYmd: '2026-11-15',
    todayYmd: '2026-11-15',
    bids: [
      bid({ bidId: 'b501' }),
      bid({ bidId: 'b431', job: { jobId: 'j9', label: '#1050 Invented', status: 'billed', finished: true, closedYmd: '2026-11-10', actualGrossProfitUsd: 33_000 } }),
      bid({ bidId: 'b545', outcome: null, outcomeYmd: null, sentYmd: '2026-10-30', customerName: null }),
    ],
  })
  return { fromYmd: '2026-09-21', toYmd: '2026-11-15', todayYmd: '2026-11-15', windowDays: 56, burden: 1.2, setting: { targetProfitPerHourUsd: 25 }, hurdle, field, ownersByJob: new Map([['j1', [{ id: 'pat', name: 'Pat Sample' }]]]), estimator, pendingFieldHours: 0, actualsUnread: 0 }
}

installDomShims()
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const names = () => [...document.querySelectorAll('[data-phone-table-name]')].map((el) => el.textContent)
const fact = (tr: Element, label: string) => [...tr.querySelectorAll('td')].find((td) => td.getAttribute('data-label') === label)!

describe('Scores on a phone', () => {
  it('the jobs read as rows that end on dollars an hour, under each table’s name', () => {
    stubPhoneWidth(true)
    read = sample()
    renderWithProviders(<PeopleScoresTab />)
    expect(screen.getByTestId('team-scores').hasAttribute('data-pay-window')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Open the 2 jobs' }))
    expect(names()).toEqual(['Who runs the jobs', 'Jobs'])
    const owner = screen.getAllByTestId('field-owner-row')[0]!
    expect(owner.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(owner.querySelector('[data-cell="title"]')!.textContent).toContain('Pat Sample')
    expect(fact(owner, 'Paid hours').textContent).toBe('520 h')
    expect(owner.querySelector('[data-cell="end"]')!.textContent).toMatch(/\/h$/)

    const [billed, noBill] = screen.getAllByTestId('field-row')
    expect(billed!.querySelector('[data-cell="title"]')!.textContent).toContain('1007 Sample Works')
    expect(fact(billed!, 'Labor ×1.2').textContent).toBe('$16,800')
    expect(fact(billed!, 'Earned').textContent).toBe('$90,000')
    expect(billed!.querySelector('[data-cell="end"]')!.textContent).toMatch(/\/h$/)
    // Nothing billed, nothing earned: the phone leaves the fact out.
    expect(fact(noBill!, 'Earned').hasAttribute('data-blank')).toBe(true)
  })

  it('the bids read as rows: what counts today, what a closeout moved, and the days a proposal has been out', () => {
    stubPhoneWidth(true)
    read = sample()
    renderWithProviders(<PeopleScoresTab />)
    fireEvent.click(screen.getByRole('button', { name: 'Open the bids' }))
    expect(names()).toEqual(['Awarded above the hurdle', 'Closed in the period', 'Out, waiting on a decision'])
    const awarded = screen.getAllByTestId('estimator-row')[0]!
    const counts = awarded.querySelector('[data-cell="end"]')!
    expect(counts.getAttribute('data-label')).toBe('Counts today')
    expect(counts.textContent).toMatch(/^\$/)
    expect(fact(awarded, 'GC').textContent).toBe('Ridgeway Builders')
    expect(fact(awarded, 'Who').textContent).toBe('Robin · Kim')

    const closed = screen.getByTestId('closeout-row')
    expect(closed.querySelector('[data-cell="end"]')!.getAttribute('data-label')).toBe('Moved by')
    expect(fact(closed, 'Actual profit').textContent).toBe('$33,000')

    const waiting = screen.getByTestId('waiting-row')
    const days = waiting.querySelector('[data-cell="end"]')!
    expect(days.getAttribute('data-label')).toBe('Days out')
    expect(days.textContent).toBe('16')
    expect(fact(waiting, 'GC').hasAttribute('data-blank')).toBe(true)
  })

  it('a desk draws no table names: its header row carries them', () => {
    read = sample()
    renderWithProviders(<PeopleScoresTab />)
    fireEvent.click(screen.getByRole('button', { name: 'Open the bids' }))
    expect(names()).toEqual([])
    expect(screen.getByRole('columnheader', { name: 'Awarded above the hurdle' })).toBeTruthy()
  })
})
