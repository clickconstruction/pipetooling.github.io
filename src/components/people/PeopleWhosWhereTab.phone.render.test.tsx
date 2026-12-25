// @vitest-environment jsdom
/**
 * People → Who's where on a phone (punch list #519): a desk reads who, when and the note from a hover, which a phone
 * has not got. A head and a lane's bar are presses there, and a press opens those words in a sheet. Made-up people.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

type Row = Record<string, unknown>
const H = vi.hoisted(() => ({ sessions: [] as Row[], blocks: [] as Row[], users: [] as Row[] }))

vi.mock('../../lib/supabase', () => {
  function builder(table: string) {
    const rows = () => (table === 'clock_sessions' ? H.sessions : table === 'job_schedule_blocks' ? H.blocks : table === 'users' ? H.users : [])
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'gte', 'lte', 'is', 'in', 'not', 'order', 'range', 'limit']) b[m] = () => b
    b.maybeSingle = () => Promise.resolve({ data: null, error: null })
    b.single = () => Promise.resolve({ data: null, error: null })
    b.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => Promise.resolve({ data: rows(), error: null, count: rows().length }).then(onFulfilled, onRejected)
    return b
  }
  return { supabase: { from: (table: string) => builder(table) } }
})

import PeopleWhosWhereTab from './PeopleWhosWhereTab'
import { startOfYmdInAppTzMs, todayYmdInAppTz } from '../../utils/dateUtils'

const TODAY = todayYmdInAppTz()
const TODAY_START_ISO = new Date(startOfYmdInAppTzMs(TODAY)).toISOString()

/** Opens today's day view: an island with a clocked helper and a listed master, and the lanes under it. */
async function openToday() {
  renderWithProviders(<PeopleWhosWhereTab authRole="dev" />)
  await screen.findByRole('region', { name: "Tess's crew" })
  const today = new Date(TODAY + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })
  screen.getAllByTitle(/open the day/).find((b) => b.textContent?.startsWith(today))!.click()
  await waitFor(() => expect(screen.getByRole('region', { name: /258 · Oak St/ })).toBeTruthy())
  return screen.getByRole('region', { name: /258 · Oak St/ })
}

describe('People → Who’s where on a phone', () => {
  beforeEach(() => {
    H.users = [
      { id: 'u-tess', name: 'Tess Rowan', role: 'master_technician' },
      { id: 'u-cal', name: 'Cal Ortiz', role: 'helpers' },
    ]
    const job = { hcp_number: '258', click_number: null, job_name: 'Oak St', job_address: '1408 Oak St', customer_name: 'Marlow', service_type_id: null }
    // Cal's open session starts at midnight and Tess's block runs the whole day, so "now" always falls inside both.
    H.sessions = [{ id: 's1', user_id: 'u-cal', work_date: TODAY, clocked_in_at: TODAY_START_ISO, clocked_out_at: null, job_ledger_id: 'job-oak', bid_id: null, jobs_ledger: job, bids: null }]
    H.blocks = [{ id: 'b1', assignee_user_id: 'u-tess', work_date: TODAY, time_start: '00:00:00', time_end: '24:00:00', job_id: 'job-oak', bid_id: null, shared_block_group_id: 'g1', jobs_ledger: job, bids: null }]
  })
  afterEach(() => {
    cleanup()
    stubPhoneWidth(false)
  })

  it('a head is a press a fingertip tall, and it opens who, their role and their time', async () => {
    stubPhoneWidth(true)
    const island = await openToday()
    const heads = island.querySelectorAll<HTMLButtonElement>('button[data-ww-head]')
    expect(heads).toHaveLength(2)
    expect(heads[0]!.style.minHeight).toBe('44px')
    // No hover words on a phone: the press carries them for a screen reader, and the sheet for the eye.
    expect(heads[0]!.getAttribute('title')).toBeNull()
    const cal = Array.from(heads).find((h) => h.getAttribute('aria-label')?.startsWith('Cal Ortiz'))!
    fireEvent.click(cal)
    const sheet = screen.getByRole('dialog', { name: 'Cal Ortiz' })
    expect(sheet.hasAttribute('data-ww-words')).toBe(true)
    expect(sheet.textContent).toContain('helper')
    expect(sheet.textContent).toContain('in 12a')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    const tess = Array.from(heads).find((h) => h.getAttribute('aria-label')?.startsWith('Tess Rowan'))!
    fireEvent.click(tess)
    expect(screen.getByRole('dialog', { name: 'Tess Rowan' }).textContent).toMatch(/listed/)
  })

  it('a lane’s bar is a press a fingertip tall and the lane wide, and it opens the job, the time and the note', async () => {
    stubPhoneWidth(true)
    await openToday()
    const bars = document.querySelectorAll<HTMLElement>('[data-ww-bar]')
    expect(bars.length).toBeGreaterThanOrEqual(2)
    expect(bars[0]!.getAttribute('role')).toBe('button')
    // The press is the bar's whole line: an hour's bar is too thin to tap by itself.
    expect(bars[0]!.style.height).toBe('44px')
    expect(bars[0]!.querySelector('[title]')).toBeNull()
    const listed = Array.from(bars).find((b) => b.getAttribute('aria-label')?.startsWith('Tess Rowan'))!
    fireEvent.click(listed)
    const sheet = screen.getByRole('dialog', { name: 'Tess Rowan' })
    expect(sheet.textContent).toContain('258 · Oak St')
    expect(sheet.textContent).toContain('listed, not clocked in')
    expect(sheet.textContent).toMatch(/never clocked/)
  })

  it('a desk keeps its hovers: no presses, no sheet, bars 20 px tall', async () => {
    const island = await openToday()
    expect(island.querySelectorAll('button[data-ww-head]')).toHaveLength(0)
    expect(document.querySelectorAll('[data-ww-bar]')).toHaveLength(0)
    expect(island.querySelectorAll('[title^="Cal Ortiz"]')).toHaveLength(1)
    // Her head and her bar both carry a hover; the bar is the one standing in a lane's track.
    const bar = Array.from(document.querySelectorAll<HTMLElement>('[title^="Tess Rowan · "]')).find((el) => el.style.position === 'absolute')!
    expect(bar.parentElement!.style.height).toBe('20px')
    expect(bar.style.height).toBe('18px')
    expect(bar.style.lineHeight).toBe('15px')
  })
})
