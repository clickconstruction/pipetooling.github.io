// @vitest-environment jsdom
/**
 * People → Utilization on a phone (punch list #519): a person's card says the average and the two totals the desk's
 * row says, and the Weeks table under it reads as rows. A desk draws its table as it did. Made-up people.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/people/fetchUtilizationBoard', async () => {
  const { buildUtilizationBoard } = await import('../../lib/people/utilization')
  // 2026-11-08 is a Sunday: the last full pay week is Nov 1 to 7.
  const tess = { id: 'u-tess', name: 'Tess Rowan', role: 'helpers', isSalary: false, recordsHoursButSalary: false }
  const day = (ymd: string, hours: number) => {
    const start = new Date(`${ymd}T07:00:00-06:00`)
    return {
      user_id: 'u-tess', work_date: ymd, clocked_in_at: start.toISOString(), clocked_out_at: new Date(start.getTime() + hours * 3_600_000).toISOString(),
      approved_at: '2026-01-01T00:00:00Z', rejected_at: null, revoked_at: null, origin: 'user_punch',
    }
  }
  const board = buildUtilizationBoard({
    todayYmd: '2026-11-08',
    nowMs: new Date('2026-11-08T15:00:00-06:00').getTime(),
    people: [tess],
    // Three long days and one short one: 37 of an assumed 40.
    sessions: [day('2026-11-02', 11), day('2026-11-03', 11), day('2026-11-04', 11), day('2026-11-05', 4)],
    answers: [],
  })
  return { fetchUtilizationBoard: async () => ({ board, people: [tess], startYmd: '2026-09-20', endYmd: '2026-11-14' }) }
})

import PeopleUtilizationTab from './PeopleUtilizationTab'
import type { AvailabilityIo } from '../../lib/people/availabilityIo'
import { UTILIZATION_LONG_DAY_HOURS } from '../../lib/people/utilization'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

const io: AvailabilityIo = { kind: 'supabase', listAnswers: async () => [], addAnswer: async (a) => ({ ...a, set_at: '2026-11-08T00:00:00Z' }) }
const LONG = `Days over ${UTILIZATION_LONG_DAY_HOURS} h`
const cells = (row: Element) =>
  Array.from(row.querySelectorAll(':scope > td')).map((td) => td.getAttribute('data-cell') ?? td.getAttribute('data-label') ?? '')

describe('People → Utilization on a phone', () => {
  afterEach(() => {
    cleanup()
    stubPhoneWidth(false)
  })

  it('a card says the average, the long days and the hours outside the drawn week', async () => {
    stubPhoneWidth(true)
    const { container } = renderWithProviders(<PeopleUtilizationTab authRole="dev" authUserId="u-dev" io={io} />)
    await waitFor(() => expect(screen.getByText('Tess Rowan')).toBeTruthy())
    const facts = container.querySelector('[data-card-facts]')!
    expect(facts.textContent).toMatch(/Average \d+%/)
    expect(facts.textContent).toContain(`${LONG} 3`)
    expect(facts.textContent).toContain('Outside the drawn hours not drawn')
    // The tab draws the phone rule itself, and its presses stand a fingertip tall under it.
    expect(container.querySelector('[data-pay-window]')).toBeTruthy()
    expect(container.querySelector('style')!.textContent).toContain('table[data-phone-stack]')
    expect(container.querySelector('table')).toBeNull()
  })

  it('Weeks reads as rows: the week, its percent at the line’s end, and each fact under its name', async () => {
    stubPhoneWidth(true)
    const { container } = renderWithProviders(<PeopleUtilizationTab authRole="dev" authUserId="u-dev" io={io} />)
    await waitFor(() => expect(screen.getByText('Tess Rowan')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Weeks' }))
    const table = container.querySelector('table[data-utilization-weeks]')!
    expect(table.hasAttribute('data-phone-stack')).toBe(true)
    const rows = Array.from(table.querySelectorAll('tbody > tr'))
    expect(cells(rows[0]!)).toEqual(['title', 'Worked', 'Of', 'end', LONG, 'Outside the drawn hours', 'whole'])
    // The week of Nov 1: 37 h of 40, three long days.
    const full = rows.find((r) => r.textContent?.includes('37 h'))!
    const tds = full.querySelectorAll(':scope > td')
    expect(tds[3]!.textContent).toBe('93%')
    expect(tds[3]!.hasAttribute('data-blank')).toBe(false)
    expect(tds[4]!.textContent).toBe('3 · longest 11 h')
    // A week with nothing on the clock draws no percent and no long days on a phone.
    const empty = rows.find((r) => r.querySelectorAll(':scope > td')[3]!.textContent === '—')!
    expect(empty.querySelectorAll(':scope > td')[3]!.hasAttribute('data-blank')).toBe(true)
    expect(empty.querySelectorAll(':scope > td')[4]!.hasAttribute('data-blank')).toBe(true)
  })

  it('a desk draws its table with every column and no card', async () => {
    const { container } = renderWithProviders(<PeopleUtilizationTab authRole="dev" authUserId="u-dev" io={io} />)
    await waitFor(() => expect(screen.getByText('Tess Rowan')).toBeTruthy())
    expect(container.querySelector('[data-card-facts]')).toBeNull()
    expect(Array.from(container.querySelectorAll('table > thead th')).map((th) => th.textContent)).toEqual([
      'Person', 'Can work', '8 weeks', 'Last week', 'Average', LONG, 'Outside the drawn hours', 'Read', '',
    ])
  })
})
