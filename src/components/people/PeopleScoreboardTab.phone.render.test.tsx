// @vitest-environment jsdom
/**
 * People → Review → Scoreboard on a phone (punch list #519): a superintendent is a row that ends its first line on
 * the bonus, the last column at a desk, and names its other figures. Made-up people, jobs and dollars.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import type { ScoreRead } from '../../lib/people/superintendentScores'

let read: ScoreRead | null = null
vi.mock('../../hooks/useSuperintendentScores', () => ({ useSuperintendentScores: () => ({ read, loading: false, error: null, reload: vi.fn() }) }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'master_technician', user: { id: 'owner' }, profileName: 'Owner' }) }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { PeopleScoreboardTab } from './PeopleScoreboardTab'

const base = { status: 'working', priceUsd: 56_343, plannedFinish: null, signedBy: 'Robin', subHours: 0, signedInPeriod: true, rateUsd: 29.01 } as const
const rows: ScoreRead['rows'] = [
  { ...base, userId: 'pat', userName: 'Pat Sample', jobId: 'j1', jobLabel: '1042 Harbor Lane Offices', awardedKind: 'bid', awardedAt: '2026-10-02T15:00:00Z', awardedHours: 516, certifiedPct: 48, signedOn: '2026-10-30', teamHours: 190, subHours: 16, hoursUnder: 41.7, scored: true, awardedUsd: 23_220, earnedUsd: 11_146, actualUsd: 9_016, keptUsd: 2_130, bonusUsd: 213 },
  { ...base, userId: 'lee', userName: 'Lee Sample', jobId: 'j2', jobLabel: '#1050 Made Up Row', awardedKind: 'book', awardedAt: '2026-10-05T15:00:00Z', awardedHours: 471, certifiedPct: 20, signedOn: '2026-10-20', teamHours: 80, hoursUnder: null, scored: false, awardedUsd: 21_195, earnedUsd: 0, actualUsd: 4_000, keptUsd: null, bonusUsd: null },
]
const READ: ScoreRead = { readsWages: true, sharePct: 10, burden: 1.2, rateUsd: 29.01, rateSource: 'roster', fromYmd: '2026-11-01', toYmd: '2026-11-30', rows }

installDomShims()
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('The superintendents’ scoreboard on a phone', () => {
  it('a row ends its first line on the bonus and names its other figures', () => {
    stubPhoneWidth(true)
    read = READ
    renderWithProviders(<PeopleScoreboardTab />)
    const [pat, lee] = screen.getAllByTestId('scoreboard-row')
    expect(pat!.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(pat!.closest('[data-pay-window]')).not.toBeNull()
    expect(pat!.querySelector('[data-cell="title"]')!.textContent).toContain('Pat Sample')
    const bonus = pat!.querySelector<HTMLElement>('[data-cell="end"]')!
    expect(bonus.getAttribute('data-label')).toBe('Bonus')
    expect(bonus.textContent).toBe('$213 · 10% of the labor kept')
    expect(bonus.style.whiteSpace).toBe('normal')
    expect(pat!.querySelector('[data-label="Hours used / earned"]')!.textContent).toContain('206 h / 248 h')
    expect(pat!.querySelector('[data-label="Labor kept"]')!.textContent).toBe('$2,130 kept')
    // Nothing scored: the figures with nothing in them are left out on a phone.
    expect(lee!.querySelector('[data-label="Hours used / earned"]')!.hasAttribute('data-blank')).toBe(true)
    expect(lee!.querySelector('[data-cell="end"]')!.hasAttribute('data-blank')).toBe(true)
    expect(lee!.querySelector('[data-label="Jobs signed off"]')!.textContent).toContain('1 not scored')
  })

  it('an opened name takes the whole line, so its jobs are not squeezed beside the bonus', () => {
    stubPhoneWidth(true)
    read = READ
    renderWithProviders(<PeopleScoreboardTab />)
    const title = screen.getAllByTestId('scoreboard-row')[0]!.querySelector<HTMLElement>('[data-cell="title"]')!
    expect(title.style.flex).toBe('')
    fireEvent.click(screen.getByRole('button', { name: /Pat Sample/ }))
    expect(title.style.flex).toBe('1 1 100%')
    expect(screen.getByTestId('scoreboard-jobs').textContent).toContain('1042 Harbor Lane Offices')
  })

  // ‹ and › drew 27 px wide: the phone rule gives a press its height and says nothing of its width.
  it('the month steps are a fingertip wide on a phone and as they were at a desk', () => {
    stubPhoneWidth(true)
    read = READ
    const phone = renderWithProviders(<PeopleScoreboardTab />)
    for (const name of ['Earlier month', 'Later month']) expect(screen.getByRole('button', { name }).style.minWidth).toBe('44px')
    phone.unmount()
    stubPhoneWidth(false)
    renderWithProviders(<PeopleScoreboardTab />)
    for (const name of ['Earlier month', 'Later month']) expect(screen.getByRole('button', { name }).style.minWidth).toBe('')
  })

  it('a desk keeps the bonus on one line and the name’s cell as it was', () => {
    read = READ
    renderWithProviders(<PeopleScoreboardTab />)
    const pat = screen.getAllByTestId('scoreboard-row')[0]!
    expect(pat.querySelector<HTMLElement>('[data-cell="end"]')!.style.whiteSpace).toBe('nowrap')
    fireEvent.click(screen.getByRole('button', { name: /Pat Sample/ }))
    expect(pat.querySelector<HTMLElement>('[data-cell="title"]')!.style.flex).toBe('')
  })
})
