// @vitest-environment jsdom
/**
 * The room the bar's controls take from a header, when it comes and goes (2026-12-26). At a desk the controls lie over
 * the first orange header. With nobody clocked in that header is *Clocked in today*, and its last column, with each
 * row's last cell under it, gives the controls room by a right padding. The first clock-in of the day moves the
 * controls up to *Currently In* and the room is given back. The cells set `padding` whole and added `paddingRight`
 * only while they gave room, so React cleared the right padding as it took the room away, logged "Removing a style
 * property during rerender (paddingRight) when a conflicting property is set (padding)", and left the cells with no
 * right padding at all.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { installDomShims, renderWithProviders, settle } from '../test/renderSmokeMocks'
import { stubPhoneWidth } from '../test/phoneWidth'
import { DashboardTeamActiveClockStrip } from './DashboardTeamActiveClockStrip'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})

/** Where the bar keeps whether *Clocked in today* is open. */
const OPEN_KEY = 'dashboard_clock_strip_clocked_in_today_expand_mode'

beforeAll(installDomShims)
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  window.localStorage.removeItem(OPEN_KEY)
})

type StripProps = ComponentProps<typeof DashboardTeamActiveClockStrip>

/** One made-up person on the clock. */
const IN = [
  { id: 's-avery', user_id: 'u-avery', clocked_in_at: '2026-12-10T13:05:00Z', clocked_out_at: null, work_date: '2026-12-10', job_ledger_id: 'job-1', bid_id: null, notes: null, users: { name: 'ZZ Test Avery' } },
] as unknown as StripProps['sessions']
const NOBODY_IN = [] as unknown as StripProps['sessions']

/** Two made-up people who worked today. */
const TODAY: StripProps['clockedInTodayRows'] = [
  { userId: 'u-avery', displayName: 'ZZ Test Avery', firstClockedInAt: '2026-12-10T13:05:00Z', hoursToday: 4, todaySessions: [], hasIntervalOverlapToday: false },
  { userId: 'u-blake', displayName: 'ZZ Test Blake', firstClockedInAt: '2026-12-10T13:40:00Z', hoursToday: 3.5, todaySessions: [], hasIntervalOverlapToday: false },
]

/** One made-up job worked today. With it, the folded section's header joins the jobs' header. */
const JOBS: NonNullable<StripProps['jobsWorkedTodayRows']> = [
  { jobLedgerId: 'job-1', label: 'ZZ Test job', addressLine: null, totalSeconds: 4 * 3600, distinctPeopleCount: 1, sessions: [] },
]

const strip = (sessions: StripProps['sessions'], jobs: StripProps['jobsWorkedTodayRows'] = []) => (
  <DashboardTeamActiveClockStrip
    sessions={sessions}
    hoursTodayByUserId={{ 'u-avery': 4, 'u-blake': 3.5 }}
    clockedInTodayRows={TODAY}
    jobsWorkedTodayRows={jobs}
    showScopeToggle
    clockStripScope="everyone"
    onClockStripScopeChange={() => {}}
    onOpenStripMyTimeEditor={() => {}}
    authUserId="u-lead"
  />
)

/** Draws the bar and opens *Clocked in today*, so each person has a row under its header. */
async function drawOpen(sessions: StripProps['sessions']) {
  const view = renderWithProviders(strip(sessions))
  await settle()
  const title = Array.from(view.container.querySelectorAll<HTMLElement>('th')).find((cell) => cell.textContent?.includes('Clocked in today ('))
  const toggle = title?.parentElement?.querySelector('button')
  if (!toggle) throw new Error('the Clocked in today header has no press to open it')
  fireEvent.click(toggle)
  await settle()
  return view
}

/** The *Clocked in today* table's last header cell, and the last cell of each person's row under it. */
function lastCells(container: HTMLElement): { head: HTMLElement; rows: HTMLElement[] } {
  const head = Array.from(container.querySelectorAll<HTMLElement>('th')).find((cell) => cell.textContent?.includes('First clock-in'))
  if (!head) throw new Error('the open Clocked in today header was not drawn')
  const table = head.closest('table')!
  const rows = Array.from(table.querySelectorAll<HTMLElement>(':scope > tbody > tr'))
    .filter((row) => row.textContent?.includes('ZZ Test'))
    .map((row) => row.lastElementChild as HTMLElement)
  return { head, rows }
}

const rerenderWarnings = (logged: { mock: { calls: unknown[][] } }) => logged.mock.calls.map((call) => call.map(String).join(' ')).filter((line) => line.includes('style property during rerender'))

describe('DashboardTeamActiveClockStrip, the room its controls take from a header', () => {
  it('gives the room back at the first clock-in and keeps each cell’s own right padding', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const view = await drawOpen(NOBODY_IN)

    // Nobody is in: the controls lie over this header, and its last column gives them room.
    const before = lastCells(view.container)
    expect(before.rows).toHaveLength(2)
    expect(before.head.style.paddingRight).toContain('clamp(')
    for (const cell of before.rows) expect(cell.style.paddingRight).toContain('clamp(')

    view.rerender(strip(IN))
    await settle()
    expect(rerenderWarnings(logged)).toEqual([])

    // Someone is in: the controls moved up to Currently In, and each cell is back to the padding it draws with.
    const after = lastCells(view.container)
    expect(after.head.style.paddingRight).toBe('0.4rem')
    expect(after.rows.map((cell) => cell.style.paddingRight)).toEqual(['0.4rem', '0.4rem'])
    logged.mockRestore()
  })

  it('takes the room again when the last person clocks out, and logs nothing either way', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const view = await drawOpen(IN)
    expect(lastCells(view.container).head.style.paddingRight).toBe('0.4rem')

    for (const [sessions, room] of [[NOBODY_IN, true], [IN, false], [NOBODY_IN, true]] as const) {
      view.rerender(strip(sessions))
      await settle()
      const { head, rows } = lastCells(view.container)
      for (const cell of [head, ...rows]) {
        if (room) expect(cell.style.paddingRight).toContain('clamp(')
        else expect(cell.style.paddingRight).toBe('0.4rem')
        // The other three sides are the cell's own throughout.
        expect(cell.style.paddingLeft).toBe('0.4rem')
      }
    }
    expect(rerenderWarnings(logged)).toEqual([])
    logged.mockRestore()
  })

  it('the joined header’s first cell keeps a right padding when the section is opened and folded again', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const view = renderWithProviders(strip(IN, JOBS))
    await settle()

    // Folded, with jobs worked: one header for both, its first cell drawn tight around the arrow.
    const cell = Array.from(view.container.querySelectorAll<HTMLElement>('th')).find((th) => th.style.paddingRight === '2px')
    if (!cell) throw new Error('the joined header was not drawn')
    const press = () => {
      const arrow = Array.from(view.container.querySelectorAll<HTMLElement>('button')).find((b) => b.getAttribute('aria-controls') === 'clocked-in-today-section-panel' || b.id === 'clocked-in-today-section-toggle')
      if (!arrow) throw new Error('the press that opens Clocked in today was not drawn')
      fireEvent.click(arrow)
    }

    press()
    await settle()
    // Open: the two headers stand apart, and the cell is a cell like the others.
    expect(cell.isConnected).toBe(true)
    expect(cell.style.paddingRight).toBe('0.4rem')

    // Round the press's three states and back to folded.
    for (let i = 0; i < 3 && cell.style.paddingRight !== '2px'; i += 1) {
      press()
      await settle()
    }
    expect(cell.style.paddingRight).toBe('2px')
    expect(rerenderWarnings(logged)).toEqual([])
    logged.mockRestore()
  })
})
