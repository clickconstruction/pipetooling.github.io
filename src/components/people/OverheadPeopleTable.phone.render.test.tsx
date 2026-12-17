// @vitest-environment jsdom
/** People → Overhead → Who makes up overhead, as rows on a phone (punch list #516). Made-up people and wages. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { OverheadPeopleTable } from './OverheadPeopleTable'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import type { OverheadSessionDetailLine } from '../../lib/overheadDailyLabor'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const DAY = '2026-12-01'
const line = (userName: string, laborUsd: number): OverheadSessionDetailLine => ({
  sessionId: userName, workDate: DAY, userName, bucket: 'office', hours: 8, laborUsd, missingWage: false, jobLedgerId: 'office-job', bidId: null,
  notes: null, clockedInAt: '2026-12-01T14:00:00.000Z', clockedOutAt: '2026-12-01T22:00:00.000Z', approved: true, wageUsdPerHour: laborUsd / 8,
})

describe('Who makes up overhead on a phone', () => {
  it('each row ends its first line on the total, names its other figures, and leaves out the empty ones', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<OverheadPeopleTable labor={[line('Dana Whitlock', 320), line('Ray Ortiz', 160)]} parts={[]} endYmd={DAY} loading={false} />)
    await settle()
    const dana = screen.getByText('Dana Whitlock').closest('tr')!
    expect(dana.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(dana.querySelector('[data-cell="end"]')!.textContent).toBe('$32067%')
    expect(dana.querySelector('[data-label="Office labor"]')!.hasAttribute('data-blank')).toBe(false)
    expect(dana.querySelector('[data-label="Bid labor"]')!.hasAttribute('data-blank')).toBe(true)
    const pool = screen.getByText('Pool').closest('tr')!
    expect(pool.querySelector('[data-cell="end"]')!.textContent).toBe('$480100%')
  })

  it('a figure opens its window, whose lines are rows too', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<OverheadPeopleTable labor={[line('Dana Whitlock', 320)]} parts={[]} endYmd={DAY} loading={false} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /^Dana Whitlock, office labor/ }))
    const win = await screen.findByRole('dialog')
    expect(win.querySelector('[data-pay-window]')).not.toBeNull()
    const day = win.querySelector('table[data-phone-stack] tbody tr')!
    expect(day.querySelector('[data-cell="end"]')!.textContent).toBe('$320.00')
    expect(day.querySelector('[data-label="Hours"]')!.textContent).toBe('8.00 h')
    expect(within(win).getByRole('button', { name: 'Close' })).toBeTruthy()
  })
})
