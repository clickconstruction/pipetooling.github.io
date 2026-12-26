// @vitest-environment jsdom
/**
 * The windows a day's hours open, at a phone's width (punch list #523, PR 4): the day audit, the clock session
 * window and Review Hours carry the pay windows' mark, a chip says its reason when pressed, and a note or a job's
 * name is drawn whole. A desk draws them as it did. Every name here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { stubPhoneWidth } from '../test/phoneWidth'

const NOTE = 'Ran the second floor rough in, then waited on the inspector and cleaned up the yard before leaving for the day'

vi.mock('../lib/supabase', () => {
  const SESSIONS = [
    {
      id: 's1',
      user_id: 'u-ada',
      clocked_in_at: '2026-09-28T13:00:00Z',
      clocked_out_at: '2026-09-28T17:00:00Z',
      work_date: '2026-09-28',
      notes: 'Ran the second floor rough in, then waited on the inspector and cleaned up the yard before leaving for the day',
      job_ledger_id: null,
      bid_id: null,
      approved_at: null,
      origin: 'app',
    },
  ]
  const TABLES: Record<string, { list: unknown[]; single: unknown }> = {
    users: { list: [{ id: 'u-ada' }], single: { id: 'u-ada' } },
    clock_sessions: { list: SESSIONS, single: null },
  }
  function makeBuilder(list: unknown[], single: unknown) {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'is', 'in', 'or', 'not', 'gte', 'lte', 'gt', 'lt', 'order', 'limit', 'insert', 'update', 'upsert', 'delete', 'abortSignal']) b[m] = () => b
    b.single = () => Promise.resolve({ data: single, error: null })
    b.maybeSingle = () => Promise.resolve({ data: single, error: null })
    b.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => Promise.resolve({ data: list, error: null }).then(f, r)
    return b
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(TABLES[table]?.list ?? [], TABLES[table]?.single ?? null),
      rpc: () => makeBuilder([], null),
      auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'viewer' } } } }) },
      channel: () => {
        const ch: Record<string, unknown> = {}
        ch.on = () => ch
        ch.subscribe = () => ch
        ch.unsubscribe = () => Promise.resolve('ok')
        return ch
      },
      removeChannel: () => {},
    },
  }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})

import { PeopleHoursDayAuditModal } from './PeopleHoursDayAuditModal'
import { ClockSessionEditSplitModal } from './ClockSessionEditSplitModal'
import { ReviewHoursModal } from './ReviewHoursModal'
import { renderWithProviders, settle } from '../test/renderSmokeMocks'

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

async function drawAudit() {
  renderWithProviders(
    <PeopleHoursDayAuditModal personName="Ada Example" workDate="2026-09-28" onClose={() => {}} initialCrewRow={null} canEditCrewJobs />,
  )
  await screen.findByText('Pending')
  await settle()
}

describe('the day audit on a phone', () => {
  it('carries the mark, draws the note whole, and a chip says its reason when pressed', async () => {
    stubPhoneWidth(true)
    await drawAudit()
    expect(screen.getByRole('dialog').hasAttribute('data-pay-window')).toBe(true)
    expect(screen.getByText(NOTE)).toBeTruthy()
    expect(screen.queryByRole('note')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pending' }))
    expect(screen.getByRole('note').textContent).toBe('Pending approval — does not count in payroll or crew assignments yet.')
    expect(screen.getByTestId('day-audit-resync-note').textContent).toContain('rebuilds this day’s assignments')
  })

  it('a desk draws it as it did: the note cut at 80, the reason on hover', async () => {
    stubPhoneWidth(false)
    await drawAudit()
    expect(screen.queryByText(NOTE)).toBeNull()
    expect(screen.getByText(`${NOTE.slice(0, 77)}…`)).toBeTruthy()
    const chip = screen.getByText('Pending')
    expect(chip.tagName).toBe('SPAN')
    expect(chip.getAttribute('title')).toBe('Pending approval — does not count in payroll or crew assignments yet.')
    expect(screen.queryByTestId('day-audit-resync-note')).toBeNull()
  })
})

describe('the clock session window on a phone', () => {
  async function drawCreate() {
    renderWithProviders(
      <ClockSessionEditSplitModal createFor={{ userId: 'u-ada', workDate: '2026-09-28' }} dayLocked onClose={() => {}} onSaved={() => {}} />,
    )
    await screen.findByTestId('clock-create-day-note')
    await settle()
  }

  it('is no wider than the screen and carries the mark', async () => {
    stubPhoneWidth(true)
    await drawCreate()
    const panel = screen.getByRole('dialog')
    expect(panel.hasAttribute('data-pay-window')).toBe(true)
    expect(panel.style.minWidth).toBe('min(320px, 100%)')
    expect(panel.style.overflowY).toBe('auto')
  })

  it('a desk keeps its padding and does not slide', async () => {
    stubPhoneWidth(false)
    await drawCreate()
    const panel = screen.getByRole('dialog')
    expect(panel.style.padding).toBe('1.5rem')
    expect(panel.style.overflowY).toBe('')
  })
})

describe('Review Hours on a phone', () => {
  async function drawReview() {
    renderWithProviders(
      <ReviewHoursModal
        people={['Ada Example']}
        initialPersonIndex={0}
        initialStartDate="2026-09-27"
        initialEndDate="2026-10-03"
        hoursRowsForPerson={() => []}
        canAddToJob={false}
        onClose={() => {}}
      />,
    )
    await screen.findByText('Breakdown')
    await settle()
  }

  it('carries the mark and draws a line’s words with no cut', async () => {
    stubPhoneWidth(true)
    await drawReview()
    expect(screen.getByRole('dialog').hasAttribute('data-pay-window')).toBe(true)
    const line = document.querySelector<HTMLElement>(`[title^="${NOTE.slice(0, 20)}"]`)
    expect(line).toBeTruthy()
    expect(line!.style.textOverflow).toBe('')
    expect(line!.style.overflowWrap).toBe('anywhere')
    // A no-job note is cut at 50 characters in the line a desk draws. A phone has no hover, so it reads the whole of it.
    expect(line!.textContent).toBe(NOTE)
  })

  it('a desk cuts the line as it did', async () => {
    stubPhoneWidth(false)
    await drawReview()
    const line = document.querySelector<HTMLElement>(`[title^="${NOTE.slice(0, 20)}"]`)
    expect(line!.style.textOverflow).toBe('ellipsis')
    expect(line!.textContent).toBe(`${NOTE.slice(0, 47)}…`)
  })
})
