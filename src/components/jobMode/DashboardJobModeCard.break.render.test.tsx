// @vitest-environment jsdom
/**
 * Punch list #473, step 3: Break on Job Mode. The clock bar is out of sight there, so the card draws Break and the
 * break in hand, and asks the bar through the break's door (`ClockBreakDoorContext`). Here a stand-in plays the bar:
 * it says what is true and counts the presses asked of it. The supabase stub is the press bar smoke's. Every name
 * here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'

const JOB_A = '00000000-0000-0000-0000-00000000aaaa'
const JOB_B = '00000000-0000-0000-0000-00000000bbbb'
const JOB_C = '00000000-0000-0000-0000-00000000cccc'

const scenario: {
  blocks: Array<Record<string, unknown>>
  openSession: Record<string, unknown> | null
  visited: Array<{ job_ledger_id: string }>
  role: string
  phone: boolean
} = { blocks: [], openSession: null, visited: [], role: 'helpers', phone: true }

function ledgerJoin(n: number) {
  return { hcp_number: `${500 + n}`, click_number: null, job_name: `Smoke Job ${n}`, job_address: `${n} Test St`, service_type_id: null }
}

function makeBlocks(): Array<Record<string, unknown>> {
  return [
    { id: 'blk-1', job_id: JOB_A, time_start: '08:00', time_end: '10:00', jobs_ledger: ledgerJoin(1) },
    { id: 'blk-2', job_id: JOB_B, time_start: '10:30', time_end: '13:00', jobs_ledger: ledgerJoin(2) },
    { id: 'blk-3', job_id: JOB_C, time_start: '14:00', time_end: '17:00', jobs_ledger: ledgerJoin(3) },
  ]
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string) {
    let single = false
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit', 'abortSignal', 'filter']) builder[m] = () => builder
    builder.single = () => { single = true; return builder }
    builder.maybeSingle = () => { single = true; return builder }
    const result = () => {
      if (table === 'job_schedule_blocks') return Promise.resolve({ data: scenario.blocks, error: null, count: 0 })
      if (table === 'clock_sessions') {
        return single
          ? Promise.resolve({ data: scenario.openSession, error: null, count: 0 })
          : Promise.resolve({ data: scenario.visited, error: null, count: 0 })
      }
      if (table === 'jobs_ledger' && single) return Promise.resolve({ data: { pct_complete: 40, status: 'working' }, error: null, count: 0 })
      return Promise.resolve({ data: single ? null : [], error: null, count: 0 })
    }
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => result().then(f, r)
    builder.catch = (r?: (e: unknown) => unknown) => result().catch(r)
    builder.finally = (f?: () => void) => result().finally(f)
    return builder
  }
  const channel = () => {
    const ch: Record<string, unknown> = {}
    ch.on = () => ch
    ch.subscribe = () => ch
    ch.unsubscribe = () => Promise.resolve('ok')
    return ch
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(table),
      rpc: () => makeBuilder('__rpc__'),
      channel,
      removeChannel: () => {},
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
      auth: {
        getSession: () => Promise.resolve({ data: { session: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      },
    },
  }
})

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' }, role: scenario.role, profileName: 'Luis Ortega' }) }))
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => scenario.phone }))

import { useEffect } from 'react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { UpdateFocusOpenerBridgeProvider } from '../../contexts/UpdateFocusOpenerBridgeContext'
import { useClockBreakDoor } from '../../contexts/ClockBreakDoorContext'
import { LedgerDisplayPrefixProvider } from '../../contexts/LedgerDisplayPrefixContext'
import type { ClockBreakDoorState } from '../../lib/clock/clockBreakDoor'
import { denverCalendarDayKey } from '../../utils/dateUtils'
import DashboardJobModeCard from './DashboardJobModeCard'

const asked = { takeBreak: vi.fn(), backToWork: vi.fn(), endBreak: vi.fn() }

/** The clock bar, as far as the door goes: it hands over its presses and says what is true. */
function BarAtTheDoor({ state }: { state: ClockBreakDoorState | null }) {
  const { register, publish } = useClockBreakDoor()
  useEffect(() => {
    if (!state) return
    register(asked)
    publish(state)
    return () => register(null)
  }, [register, publish, state])
  return null
}

const ON_THE_CLOCK: ClockBreakDoorState = { offered: true, inHand: null, sending: null }
const startedAtMs = Date.now() - 14 * 60 * 1000
const ON_A_BREAK: ClockBreakDoorState = {
  offered: false,
  sending: null,
  inHand: { sessionId: 'sess-1', startedAtMs, day: denverCalendarDayKey(startedAtMs), jobLedgerId: JOB_B, bidId: null, notes: 'Set the tub', about: '502 · Smoke Job 2' },
}

function renderCard(state: ClockBreakDoorState | null, canClockOut = true) {
  return renderWithProviders(
    <UpdateFocusOpenerBridgeProvider>
      <BarAtTheDoor state={state} />
      <LedgerDisplayPrefixProvider authUserId="u1">
        <DashboardJobModeCard userId="u1" onLeaveReport={() => {}} onTurnaway={() => {}} canClockOut={canClockOut} />
      </LedgerDisplayPrefixProvider>
    </UpdateFocusOpenerBridgeProvider>,
  )
}

function viewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
  scenario.phone = width <= 640
}

const onTheJob = () => Object.assign(scenario, { blocks: makeBlocks(), openSession: { id: 'sess-1', job_ledger_id: JOB_B, bid_id: null }, visited: [{ job_ledger_id: JOB_A }], role: 'helpers' })
const offTheClock = () => Object.assign(scenario, { blocks: makeBlocks(), openSession: null, visited: [{ job_ledger_id: JOB_A }], role: 'helpers' })

afterEach(() => {
  cleanup()
  for (const fn of Object.values(asked)) fn.mockReset()
  document.documentElement.style.removeProperty('--job-mode-press-bar')
})

describe('DashboardJobModeCard — Break (punch list #473, step 3)', { timeout: 15_000 }, () => {
  it('on a phone, Break sits on the bar before Clock out, and a press asks the clock bar with the job in words', async () => {
    viewport(375)
    onTheJob()
    renderCard(ON_THE_CLOCK)
    const brk = await screen.findByTestId('job-mode-press-break')
    expect(brk.textContent).toBe('Break')
    const bar = screen.getByTestId('job-mode-press-bar')
    const order = [...bar.querySelectorAll('button')].map((b) => b.getAttribute('data-testid'))
    expect(order.indexOf('job-mode-press-break')).toBe(order.indexOf('job-mode-press-clock-out') - 1)
    fireEvent.click(brk)
    expect(asked.takeBreak).toHaveBeenCalledTimes(1)
    expect(String(asked.takeBreak.mock.calls[0]![0])).toMatch(/Smoke Job 2/)
    // The quiet line under the card is the desk's, never drawn on a phone.
    expect(screen.queryByTestId('job-mode-break')).toBeNull()
  })

  it('at a desk, Break is a quiet press beside the quiet Clock out', async () => {
    viewport(1200)
    onTheJob()
    renderCard(ON_THE_CLOCK)
    const brk = await screen.findByTestId('job-mode-break')
    expect(brk.textContent).toBe('Break')
    expect(brk.parentElement).toBe(screen.getByRole('button', { name: 'Clock out' }).parentElement)
    fireEvent.click(brk)
    expect(asked.takeBreak).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('job-mode-press-bar')).toBeNull()
  })

  it('a salaried person has no Break, and neither has a card with no clock bar behind it', async () => {
    viewport(1200)
    onTheJob()
    const first = renderCard(ON_THE_CLOCK, false)
    await screen.findByText(/Today · 1 of 3 done/)
    expect(screen.queryByTestId('job-mode-break')).toBeNull()
    first.unmount()
    renderCard(null)
    await screen.findByText(/Today · 1 of 3 done/)
    expect(screen.getByRole('button', { name: 'Clock out' })).toBeTruthy()
    expect(screen.queryByTestId('job-mode-break')).toBeNull()
  })

  it('on a break at a desk, the card says so and holds Back to work and Done for the day', async () => {
    viewport(1200)
    offTheClock()
    renderCard(ON_A_BREAK)
    const band = await screen.findByTestId('job-mode-on-break')
    expect(band.querySelector('[role="status"]')?.textContent).toMatch(/^On a break since .+ · 0:1[45]:\d\d · not on the clock$/)
    const back = screen.getByRole('button', { name: 'Back to work · 502 · Smoke Job 2' })
    fireEvent.click(back)
    expect(asked.backToWork).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Done for the day' }))
    expect(asked.endBreak).toHaveBeenCalledTimes(1)
    // The card's own day press is the way onto something else, so the band has no Clock In… of its own.
    expect(band.querySelectorAll('button')).toHaveLength(2)
    expect(screen.queryByTestId('job-mode-break')).toBeNull()
  })

  it('on a break on a phone, Back to work is on the bar and the band keeps the line and Done for the day', async () => {
    viewport(375)
    offTheClock()
    renderCard(ON_A_BREAK)
    const band = await screen.findByTestId('job-mode-on-break')
    expect(band.querySelectorAll('button')).toHaveLength(1)
    const back = screen.getByTestId('job-mode-press-back-to-work')
    expect(back.textContent).toBe('Back to work')
    expect(screen.getAllByRole('button', { name: 'Back to work' })).toHaveLength(1)
    fireEvent.click(back)
    expect(asked.backToWork).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('job-mode-press-break')).toBeNull()
    expect(screen.queryByTestId('job-mode-press-clock-out')).toBeNull()
  })

  it('while a press of the two is being sent, Break takes no second press', async () => {
    viewport(375)
    onTheJob()
    renderCard({ offered: true, inHand: null, sending: 'break' })
    const brk = (await screen.findByTestId('job-mode-press-break')) as HTMLButtonElement
    expect(brk.disabled).toBe(true)
    await act(async () => {})
  })
})
