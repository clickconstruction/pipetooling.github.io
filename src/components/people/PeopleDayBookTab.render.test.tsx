// @vitest-environment jsdom
/**
 * Render smoke for People → Day book (to-dos/day-book): the three viewer shapes
 * the RPC can answer with (payroll viewer with the person select and amounts;
 * a self-only viewer with neither), the deploy window before the migration is
 * pushed, and today's "left" figure riding on a line.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import { dayBookMonthOf } from '../../lib/people/dayBookRhythm'

type RpcResult = { data: unknown; error: { message?: string } | null }
const H = vi.hoisted(() => ({ rpc: vi.fn(async (_fn?: unknown, _args?: unknown): Promise<RpcResult> => ({ data: null, error: null })) }))

vi.mock('../../lib/supabase', () => ({ supabase: { rpc: H.rpc } }))
vi.mock('../../hooks/usePendingHoursApprovalsNudge', () => ({
  usePendingHoursApprovalsNudge: () => ({ approvals: { sessions: 48, totalHours: 200, people: 9, oldestAgeDays: 3 }, refresh: () => {} }),
}))
vi.mock('../../hooks/useArBankUnallocatedCount', () => ({ useArBankUnallocatedCount: () => ({ count: 1, refetch: async () => {} }) }))
vi.mock('../../hooks/useJobContractsNudge', () => ({ useJobContractsNudge: () => ({ nudge: null }) }))

import PeopleDayBookTab from './PeopleDayBookTab'

const parts = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
const get = (k: string) => parts.find((x) => x.type === k)?.value ?? ''
const today = `${get('year')}-${get('month')}-${get('day')}`
const payload = (over: Record<string, unknown>) => ({
  from: '2026-09-14',
  to: '2026-09-20',
  viewer: { can_see_money: true, can_pick_person: true, user_id: 'u-robert' },
  users: [
    { id: 'u-taunya', name: 'Taunya', role: 'assistant' },
    { id: 'u-jordan', name: 'Jordan', role: 'assistant' },
  ],
  jobs: [
    { id: 'job-102', hcp_number: '102', click_number: null, job_name: 'Halvorsen' },
    { id: 'job-258', hcp_number: '258', click_number: null, job_name: 'Dunmere Mallin' },
  ],
  ref_people: [],
  sessions: [{ user_id: 'u-taunya', work_date: today, clocked_in_at: `${today}T12:52:00Z`, clocked_out_at: null, on_bid: false, note: 'bids and office' }],
  events: [
    { actor_user_id: 'u-taunya', at: `${today}T14:00:00Z`, day: today, kind: 'billed', ref_type: 'job', ref_id: 'job-102', amount_usd: 5355, detail: { invoice_id: 'a' } },
    { actor_user_id: 'u-taunya', at: `${today}T14:10:00Z`, day: today, kind: 'billed', ref_type: 'job', ref_id: 'job-258', amount_usd: 8845, detail: { invoice_id: 'b' } },
    { actor_user_id: 'u-taunya', at: `${today}T15:00:00Z`, day: today, kind: 'approval', ref_type: 'person', ref_id: 'p-1', amount_usd: null, detail: { hours: 8 } },
  ],
  system_counts: [{ day: today, kind: 'billed', n: 2 }],
  ...over,
})

beforeEach(() => {
  H.rpc.mockReset()
  H.rpc.mockImplementation(async () => ({ data: payload({}), error: null }))
})
afterEach(cleanup)

describe('PeopleDayBookTab', () => {
  it('a payroll viewer gets the person select, amounts, the system count and today’s left figure', async () => {
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
    await waitFor(() => expect(screen.getByText('Billed 2')).toBeTruthy())
    expect(screen.getByLabelText('Person')).toBeTruthy()
    expect(screen.getAllByText('$14,200')).toHaveLength(2) // the line and the range tile
    expect(screen.getByText(/and 2 more by the system/)).toBeTruthy()
    expect(screen.getByText(/48 still waiting/)).toBeTruthy()
    expect(screen.getByText(/Taunya’s note at clock-out/)).toBeTruthy()
    expect(screen.getByText(/on the clock/)).toBeTruthy()
  })

  // Punch list #519: ◀ and ▶ stood 21 × 22 px on a phone, Week and Month 25 px tall, the kind chips 27.
  it('carries the phone rule: every press 44 px tall, the pager’s steps 44 px wide, the Person pick at 16 px', async () => {
    const { container } = renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
    await waitFor(() => expect(screen.getByText('Billed 2')).toBeTruthy())
    const tab = container.querySelector('[data-day-book-tab]')!
    expect(tab.hasAttribute('data-pay-window')).toBe(true)
    const css = tab.querySelector('style')!.textContent!
    expect(css).toContain('[data-pay-window] button { min-height: 44px !important; }')
    expect(css).toContain('[data-day-book-tab] [data-day-book-pager] button { min-width: 44px; }')
    expect(css).toContain('[data-pay-window] select { box-sizing: border-box; height: 44px !important; }')
    // The rule is inside the phone's media query alone, so a desk takes nothing from it.
    expect(css.replace(/@media \(max-width: 640px\) \{[^@]*/g, '').trim()).toBe('')
    const pager = screen.getByRole('group', { name: 'Range' })
    expect(pager.hasAttribute('data-day-book-pager')).toBe(true)
    expect(pager.contains(screen.getByRole('button', { name: 'Earlier week' }))).toBe(true)
    for (const name of ['Week', 'Month', 'This week']) expect(tab.contains(screen.getByRole('button', { name }))).toBe(true)
    expect(tab.contains(screen.getByLabelText('Person'))).toBe(true)
  })

  // Empty state (punch list #184, sweep C): a range with no office day offers the pager's own Earlier week.
  it('a range with no office day offers Earlier week, which loads the week before', async () => {
    H.rpc.mockImplementation(async () => ({ data: payload({ sessions: [], events: [], system_counts: [] }), error: null }))
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
    await waitFor(() => expect(document.querySelector('[data-empty-state]')?.textContent).toBe('No office days in this range. Earlier week shows the week before.'))
    const lastFrom = () => (H.rpc.mock.calls[H.rpc.mock.calls.length - 1]?.[1] as { p_from?: string } | undefined)?.p_from
    const firstFrom = lastFrom()
    fireEvent.click(document.querySelector('[data-empty-state] button') as HTMLButtonElement)
    await waitFor(() => expect(lastFrom()).not.toBe(firstFrom))
    const nextFrom = lastFrom()
    expect(new Date(`${firstFrom}T12:00:00Z`).getTime() - new Date(`${nextFrom}T12:00:00Z`).getTime()).toBe(7 * 86_400_000)
  })

  it('a self-only viewer gets no person select and no amounts, whatever the prop says', async () => {
    H.rpc.mockImplementation(async () => ({
      data: payload({
        viewer: { can_see_money: false, can_pick_person: false, user_id: 'u-taunya' },
        events: [{ actor_user_id: 'u-taunya', at: `${today}T14:00:00Z`, day: today, kind: 'billed', ref_type: 'job', ref_id: 'job-102', amount_usd: null, detail: { invoice_id: 'a' } }],
      }),
      error: null,
    }))
    renderWithProviders(<PeopleDayBookTab authUserId="u-taunya" authRole="assistant" canPickPerson={false} />)
    await waitFor(() => expect(screen.getByText('Billed 1')).toBeTruthy())
    expect(screen.queryByLabelText('Person')).toBeNull()
    expect(screen.queryByText(/\$\d/)).toBeNull()
  })

  it('says so in the deploy window before the migration is pushed', async () => {
    H.rpc.mockImplementation(async () => ({ data: null, error: { message: 'Could not find the function public.get_day_book_payload(p_from, p_to) in the schema cache' } }))
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
    await waitFor(() => expect(screen.getByText(/not live in the database yet/)).toBeTruthy())
  })

  it('the Schedule chip is live and narrows to the schedule line', async () => {
    H.rpc.mockImplementation(async () => ({
      data: payload({
        events: [
          { actor_user_id: 'u-taunya', at: `${today}T14:00:00Z`, day: today, kind: 'billed', ref_type: 'job', ref_id: 'job-102', amount_usd: 5355, detail: { invoice_id: 'a' } },
          { actor_user_id: 'u-taunya', at: `${today}T15:00:00Z`, day: today, kind: 'schedule', ref_type: 'job', ref_id: 'job-258', amount_usd: null, detail: { change: 'moved', block_id: 'b1', assignee_user_id: 'p-1', work_date: today } },
          { actor_user_id: 'u-taunya', at: `${today}T15:05:00Z`, day: today, kind: 'schedule', ref_type: 'job', ref_id: 'job-258', amount_usd: null, detail: { change: 'reassigned', block_id: 'b2', assignee_user_id: 'p-2', work_date: today } },
        ],
      }),
      error: null,
    }))
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
    await waitFor(() => expect(screen.getByText('Updated the schedule')).toBeTruthy())
    const chip = screen.getByRole('button', { name: 'Schedule' }) as HTMLButtonElement
    expect(chip.disabled).toBe(false)
    expect(screen.getByText(/2 people · 2 blocks/)).toBeTruthy()
    fireEvent.click(chip)
    await waitFor(() => expect(screen.queryByText('Billed 1')).toBeNull())
    expect(screen.getByText('Updated the schedule')).toBeTruthy()
  })

  it('a past day’s Approved line ends with what the RPC reconstructed as still waiting', async () => {
    const past = '2026-09-14'
    H.rpc.mockImplementation(async () => ({
      data: payload({
        sessions: [{ user_id: 'u-taunya', work_date: past, clocked_in_at: `${past}T12:52:00Z`, clocked_out_at: `${past}T21:00:00Z`, on_bid: false, note: '' }],
        events: [{ actor_user_id: 'u-taunya', at: `${past}T15:00:00Z`, day: past, kind: 'approval', ref_type: 'person', ref_id: 'p-1', amount_usd: null, detail: { hours: 8 } }],
        system_counts: [],
        queue: [{ day: past, kind: 'approvals', n: 12 }],
      }),
      error: null,
    }))
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
    await waitFor(() => expect(screen.getByText('Approved 1 clock session')).toBeTruthy())
    expect(screen.getByText(/12 still waiting/)).toBeTruthy()
    expect(screen.queryByText(/48 still waiting/)).toBeNull() // the live figure is today's only
  })

  it('an estimator’s day: bids sent with their labels and value, the bid session named, and the strip for a picked person', async () => {
    H.rpc.mockImplementation(async () => ({
      data: payload({
        users: [{ id: 'u-wendi', name: 'Wendi', role: 'estimator' }],
        bids: [{ id: 'bid-483', bid_number: '483', project_name: 'Linmor Hill' }],
        sessions: [{ user_id: 'u-wendi', work_date: today, clocked_in_at: `${today}T13:00:00Z`, clocked_out_at: `${today}T17:00:00Z`, on_bid: true, bid_id: 'bid-483', note: '' }],
        events: [{ actor_user_id: 'u-wendi', at: `${today}T15:00:00Z`, day: today, kind: 'bid_sent', ref_type: 'bid', ref_id: 'bid-483', amount_usd: 412000, detail: { gcs: 3 } }],
        system_counts: [],
        estimating: { person: 'u-wendi', money: true, prev_from: '2026-08-01', prev_to: '2026-08-31', windows: { now: { sent_n: 5, sent_usd: 264159, late_n: 4, hit_decided_n: 2, hit_rate: 0, lost_n: 2, lost_no_reason_n: 2 }, was: {} } },
      }),
      error: null,
    }))
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
    await waitFor(() => expect(screen.getByText('Sent 1 bid')).toBeTruthy())
    expect(screen.getByText('BP483')).toBeTruthy()
    expect(screen.getByText(/to 3 GCs/)).toBeTruthy()
    expect(screen.getAllByText('$412,000').length).toBeGreaterThan(0)
    expect(screen.getByText(/\(BP483\)/)).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Estimating' })).toBeTruthy()
    expect(screen.getByText('4 of 5')).toBeTruthy()
    expect(screen.getByText(/by value · 2 decided/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Bid vs actual/ })).toBeTruthy()
  })

  it('Month draws the rhythm grid — kinds as rows, initials in the cells — and a cell opens its day', async () => {
    // The RPC echoes the range it was asked for; Month asks for the whole month.
    H.rpc.mockImplementation(async (_fn: unknown, args: unknown) => {
      const a = args as { p_from: string; p_to: string }
      return { data: payload({ from: a.p_from, to: a.p_to }), error: null }
    })
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
    await waitFor(() => expect(screen.getByText('Billed 2')).toBeTruthy())
    const month = screen.getByRole('button', { name: 'Month' }) as HTMLButtonElement
    expect(month.disabled).toBe(false)
    fireEvent.click(month)
    await waitFor(() => expect(screen.getByRole('table', { name: 'Month rhythm' })).toBeTruthy())
    expect(screen.getByRole('button', { name: 'This month' })).toBeTruthy()
    expect(screen.getAllByRole('rowheader').map((r) => r.firstChild?.textContent)).toEqual(['Billing', 'Deposits', 'Contracts', 'Approvals', 'Schedule', 'Estimating'])
    const doneCells = screen.getAllByRole('cell').filter((c) => c.getAttribute('data-state') === 'done')
    expect(doneCells.length).toBeGreaterThan(0)
    expect(doneCells[0]!.textContent).toBe('T')
    expect(screen.queryAllByRole('cell').filter((c) => c.getAttribute('data-state') === 'gap')).toHaveLength(0)
    fireEvent.click(doneCells[0]!)
    await waitFor(() => expect(screen.getByRole('button', { name: 'This week' })).toBeTruthy())
    expect(screen.getByText('Billed 2')).toBeTruthy()
    expect(dayBookMonthOf(today).from <= today).toBe(true)
  })

  it('opens where the page last left it, when the link names no week', async () => {
    const memory = { current: { from: '2026-08-10', to: '2026-08-16', person: 'u-taunya', view: 'week' as const } }
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson memory={memory} />)
    await waitFor(() => expect(H.rpc).toHaveBeenCalled())
    expect(H.rpc.mock.calls[0]![1]).toEqual({ p_from: '2026-08-10', p_to: '2026-08-16', p_person: 'u-taunya' })
  })

  it('a remembered person is not opened for a viewer who may not pick one', async () => {
    const memory = { current: { from: '2026-08-10', to: '2026-08-16', person: 'u-taunya', view: 'week' as const } }
    renderWithProviders(<PeopleDayBookTab authUserId="u-taunya" authRole="assistant" canPickPerson={false} memory={memory} />)
    await waitFor(() => expect(H.rpc).toHaveBeenCalled())
    expect(H.rpc.mock.calls[0]![1]).toEqual({ p_from: '2026-08-10', p_to: '2026-08-16' })
  })

  it('Month from a week that starts in the last month opens the month that holds today (v2.4291)', async () => {
    // Oct 1 2026 is a Thursday: its week runs Mon Sep 28 – Sun Oct 4. Only Date is faked, so waitFor's timers still run.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T17:00:00Z'))
    try {
      H.rpc.mockImplementation(async (_fn: unknown, args: unknown) => {
        const a = args as { p_from: string; p_to: string }
        return { data: payload({ from: a.p_from, to: a.p_to }), error: null }
      })
      renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson />)
      await waitFor(() => expect(H.rpc).toHaveBeenCalled())
      expect(H.rpc.mock.calls[0]![1]).toMatchObject({ p_from: '2026-09-28', p_to: '2026-10-04' })
      fireEvent.click(await screen.findByRole('button', { name: 'Month' }))
      await waitFor(() => expect(H.rpc.mock.calls.some((c) => (c[1] as { p_from: string }).p_from === '2026-10-01')).toBe(true))
      expect(H.rpc.mock.calls[H.rpc.mock.calls.length - 1]![1]).toMatchObject({ p_from: '2026-10-01', p_to: '2026-10-31' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('tells the page where it is, so the next opening finds it', async () => {
    const memory: { current: { from: string; to: string; person: string | null; view?: 'week' | 'month' } | null } = { current: null }
    H.rpc.mockImplementation(async (_fn: unknown, args: unknown) => {
      const a = args as { p_from: string; p_to: string }
      return { data: payload({ from: a.p_from, to: a.p_to }), error: null }
    })
    renderWithProviders(<PeopleDayBookTab authUserId="u-robert" authRole="dev" canPickPerson memory={memory} />)
    await waitFor(() => expect(screen.getByText('Billed 2')).toBeTruthy())
    expect(memory.current?.view).toBe('week')
    expect(memory.current!.from <= today && today <= memory.current!.to).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Month' }))
    await waitFor(() => expect(memory.current?.view).toBe('month'))
    expect(memory.current).toMatchObject(dayBookMonthOf(today))
  })
})
