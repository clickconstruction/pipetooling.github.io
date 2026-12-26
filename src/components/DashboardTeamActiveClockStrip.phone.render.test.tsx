// @vitest-environment jsdom
/**
 * The clocked-in strip at a phone's width (the phone walk of 2026-12-25). *Currently in* was a desk table, 569 px wide
 * in a 328 px frame, with presses 15 to 24 px tall. On a phone it reads as rows, its controls stand in a band of
 * their own over it, and the strip brings its own phone rule, since it draws on the Dashboard and on People → Hours.
 * jsdom reads no media rule, so the sizes are the sealed frame's; this holds the marks the rule reads.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { installDomShims, renderWithProviders, settle } from '../test/renderSmokeMocks'
import { stubPhoneWidth } from '../test/phoneWidth'
import { DashboardTeamActiveClockStrip } from './DashboardTeamActiveClockStrip'
import { CLOCK_STRIP_PHONE_CSS } from '../lib/clockStripPhone'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})

beforeAll(installDomShims)
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

type StripProps = ComponentProps<typeof DashboardTeamActiveClockStrip>

/** Two made-up people clocked in: one on a job with a note, one on a job with none. */
const SESSIONS = [
  { id: 's-avery', user_id: 'u-avery', clocked_in_at: '2026-12-10T13:05:00Z', clocked_out_at: null, work_date: '2026-12-10', job_ledger_id: 'job-1', bid_id: null, notes: 'Second floor rough-in, north wing', users: { name: 'ZZ Test Avery' } },
  { id: 's-blake', user_id: 'u-blake', clocked_in_at: '2026-12-10T13:40:00Z', clocked_out_at: null, work_date: '2026-12-10', job_ledger_id: 'job-2', bid_id: null, notes: null, users: { name: 'ZZ Test Blake' } },
] as unknown as StripProps['sessions']

async function drawStrip(phone: boolean) {
  stubPhoneWidth(phone)
  const view = renderWithProviders(
    <DashboardTeamActiveClockStrip
      sessions={SESSIONS}
      hoursTodayByUserId={{ 'u-avery': 2.5, 'u-blake': 1 }}
      clockedInTodayRows={[]}
      showJobBidColumn
      showScopeToggle
      clockStripScope="everyone"
      onClockStripScopeChange={() => {}}
      onOpenStripMyTimeEditor={() => {}}
      authUserId="u-lead"
    />,
  )
  await settle()
  const strip = view.container.querySelector<HTMLElement>('[data-clock-strip]')!
  return { view, strip, table: strip.querySelector<HTMLTableElement>('table[data-phone-stack]')! }
}

describe('DashboardTeamActiveClockStrip on a phone', () => {
  it('brings its own phone rule, on any page that draws it', async () => {
    const { view } = await drawStrip(true)
    const rules = view.container.querySelectorAll('style[data-clock-strip-phone]')
    expect(rules).toHaveLength(1)
    expect(rules[0]!.textContent).toBe(CLOCK_STRIP_PHONE_CSS)
  })

  it('Currently in reads as rows: the name leads, today’s hours end the line, the session is named, the job has a line', async () => {
    const { table } = await drawStrip(true)
    const rows = Array.from(table.querySelectorAll(':scope > tbody > tr'))
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      const cells = Array.from(row.children) as HTMLElement[]
      expect(cells.map((c) => c.getAttribute('data-cell') ?? `label:${c.getAttribute('data-label')}`)).toEqual(['title', 'end', 'label:Session | In', 'whole'])
      // The job's column asks no width of its own, where a desk asks 14rem.
      expect(cells[3]!.style.minWidth).toBe('0')
    }
    expect(within(rows[0] as HTMLElement).getByText('ZZ Test Avery')).toBeTruthy()
    expect(within(rows[0] as HTMLElement).getByRole('button', { name: "Edit today's time for ZZ Test Avery" }).textContent).toBe('2.50h')
  })

  it('a note wraps, and a session with no note draws no dash of its own', async () => {
    const { table } = await drawStrip(true)
    const memos = Array.from(table.querySelectorAll<HTMLElement>('[data-strip-memo]'))
    expect(memos.map((m) => [m.textContent, m.hasAttribute('data-memo-blank'), m.hasAttribute('data-strip-wrap')])).toEqual([
      ['Second floor rough-in, north wing', false, true],
      ['—', true, true],
    ])
  })

  it('the header row a phone hides gives its count to a line over the rows', async () => {
    const { strip } = await drawStrip(true)
    expect(strip.querySelector('[data-clock-strip-count]')!.textContent).toBe('Currently in (2)')
  })

  it('the controls stand in a band of their own, where a desk lays them over the header', async () => {
    const { strip } = await drawStrip(true)
    const controls = strip.querySelector<HTMLElement>('[data-clock-strip-controls]')!
    expect(controls.style.position).toBe('')
    expect((controls.parentElement as HTMLElement).style.paddingTop).toBe('')
    expect(within(controls).getByRole('button', { name: 'Company' })).toBeTruthy()
    expect(within(controls).getByRole('button', { name: /open the clocked-in map/ })).toBeTruthy()
  })
})

describe('DashboardTeamActiveClockStrip at a desk', () => {
  it('draws the table with its header and its controls over it, as it did', async () => {
    const { strip, table } = await drawStrip(false)
    expect(strip.querySelector('[data-clock-strip-count]')).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'Currently in: 2 people' }).textContent).toBe('Currently In (2)')
    expect(strip.querySelector<HTMLElement>('[data-clock-strip-controls]')!.style.position).toBe('absolute')
    const job = table.querySelector<HTMLElement>(':scope > tbody > tr > td[data-cell="whole"]')!
    expect(job.style.minWidth).toBe('14rem')
  })
})
