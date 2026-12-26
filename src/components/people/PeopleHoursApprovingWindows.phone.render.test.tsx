// @vitest-environment jsdom
/**
 * The three windows that approve hours, at a phone's width (punch list #523, PR 2): the approvals list, Approve pending
 * hours and a cell's pending sessions. Each carries the pay windows' mark, a table reads as rows, and what a desk reads
 * on a hover is drawn or sits behind a press. A desk draws them as it did. Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderSettled, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import type { TypedStamp } from '../../lib/clock/typedHours'
import type { PeopleHoursPendingByCellMap, PeopleHoursPendingCellEntry } from '../../lib/peopleHoursPendingByCell'
import type { ClockSessionRow } from '../../types/clockSessions'

const stampsBox: { current: Map<string, TypedStamp> } = { current: new Map() }
const rowsBox: { current: ClockSessionRow[] } = { current: [] }

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller' })
})
vi.mock('../../hooks/useTypedStamps', () => ({
  useTypedStamps: () => ({ stamps: stampsBox.current, reload: () => {} }),
}))
vi.mock('../../lib/people/fetchAllPendingClockSessions', () => ({
  PENDING_APPROVALS_FETCH_CAP: 2000,
  fetchAllPendingClockSessions: async () => rowsBox.current,
}))
vi.mock('../../lib/people/fetchScheduleBlocks', () => ({ fetchScheduleBlocksForRange: async () => [] }))
vi.mock('../../lib/clock/loadTypedHoursWaiting', () => ({ loadTypedHoursWaiting: async () => [], confirmTypedEntry: async () => null }))
vi.mock('../../lib/clock/clockCarryIo', () => ({ fetchClockCarryPairs: async () => [] }))
const pressIo = vi.hoisted(() => ({ readSetup: vi.fn(), readJobPoints: vi.fn(), readPhones: vi.fn() }))
vi.mock('../../lib/clock/pressPlaceLineIo', () => ({ supabasePressLineIo: pressIo }))

import { PeopleHoursApprovalsQueueModal } from './PeopleHoursApprovalsQueueModal'
import { PeopleHoursBulkApprovePendingModal } from './PeopleHoursBulkApprovePendingModal'
import { PeopleHoursPendingCellPopover } from './PeopleHoursPendingCellPopover'

const LONG_NOTE = 'Stayed to finish the second floor rough in after the inspector asked for one more test'

function session(id: string, inIso: string, outIso: string, notes: string): ClockSessionRow {
  return {
    id,
    user_id: 'ada',
    clocked_in_at: inIso,
    clocked_out_at: outIso,
    work_date: inIso.slice(0, 10),
    notes,
    job_ledger_id: null,
    bid_id: null,
    clock_in_lat: null,
    clock_in_lng: null,
    clock_out_lat: null,
    clock_out_lng: null,
    clock_in_location_source: null,
    clock_out_location_source: null,
    approved_at: null,
    approved_by: null,
    rejected_at: null,
    rejected_by: null,
    revoked_at: null,
    revoked_by: null,
    users: { name: 'Ada Example' },
    approved_by_user: null,
    rejected_by_user: null,
    revoked_by_user: null,
  } as ClockSessionRow
}

// One long day with no job, and one ordinary morning that someone typed for her.
const longDay = session('long', '2026-09-28T13:00:00Z', '2026-09-29T02:30:00Z', LONG_NOTE)
const morning = session('typed', '2026-09-29T13:00:00Z', '2026-09-29T17:00:00Z', 'Her text')

function typedStamp(hold: TypedStamp['hold']): TypedStamp {
  return {
    hold,
    entries: [
      { id: 'e1', kind: 'added', typedBy: 'ben', typedByName: 'Ben Sample', typedAt: new Date().toISOString(), seconds: 14400, daySecondsBefore: 0, daySecondsAfter: 14400, self: false, confirmedByName: null, confirmedAt: null },
    ],
  }
}

const entry: PeopleHoursPendingCellEntry = {
  personName: 'Ada Example',
  workDate: '2026-09-28',
  userId: 'ada',
  count: 2,
  pendingHours: 17.5,
  peopleHoursValue: 0,
  diffHours: 17.5,
  sessionIds: ['long', 'typed'],
  sessions: [longDay, morning],
}
const cells: PeopleHoursPendingByCellMap = new Map([['Ada Example|2026-09-28', entry]])

beforeEach(() => {
  rowsBox.current = [longDay, morning]
  stampsBox.current = new Map([['typed', typedStamp('typed')]])
  pressIo.readSetup.mockResolvedValue(null)
  pressIo.readJobPoints.mockResolvedValue([])
  pressIo.readPhones.mockResolvedValue([])
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

async function openQueue() {
  await renderSettled(<PeopleHoursApprovalsQueueModal onClose={() => {}} onChanged={() => {}} onEditSession={() => {}} authUserId="viewer" reloadKey={0} />, {
    loaded: () => screen.findByText('Ada Example'),
  })
  fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
  await settle()
}

describe('the approvals list on a phone', () => {
  it('carries the pay windows’ mark, and a session’s presses stand under its facts', async () => {
    stubPhoneWidth(true)
    await openQueue()
    const panel = screen.getByRole('dialog', { name: 'Hours approvals, every week' }).firstElementChild as HTMLElement
    expect(panel.hasAttribute('data-pay-window')).toBe(true)
    const row = screen.getByText(`“${LONG_NOTE}”`).closest('div[style*="grid"]') as HTMLElement
    expect(row.style.gridTemplateColumns).toBe('minmax(0, 1fr)')
  })

  it('a chip is a press, and its reason draws under it', async () => {
    stubPhoneWidth(true)
    await openQueue()
    const chip = screen.getByRole('button', { name: '⚠ long day' })
    expect(chip.hasAttribute('data-press-in-line')).toBe(true)
    expect(screen.queryByRole('note')).toBeNull()
    fireEvent.click(chip)
    expect(screen.getByRole('note').textContent).toMatch(/^Longer than 12 hours/)
    fireEvent.click(screen.getAllByRole('button', { name: '⚠ no job' })[0]!)
    expect(screen.getAllByRole('note').map((n) => n.textContent).join(' ')).toMatch(/No job or bid/)
  })

  it('a note is drawn whole, and the words of the bar’s hovers are on the screen', async () => {
    stubPhoneWidth(true)
    await openQueue()
    const note = screen.getByText(`“${LONG_NOTE}”`)
    expect(note.style.textOverflow).toBe('')
    expect(note.style.whiteSpace).toBe('')
    const words = screen.getByTestId('approvals-phone-notes').textContent ?? ''
    expect(words).toContain('Whoever typed them cannot approve them.')
    expect(words).toContain('1 typed by hand or held')
  })

  it('a desk draws the list as it did: two columns, the reason on hover, no added words', async () => {
    stubPhoneWidth(false)
    await openQueue()
    const row = screen.getByText(`“${LONG_NOTE}”`).closest('div[style*="grid"]') as HTMLElement
    expect(row.style.gridTemplateColumns).toBe('minmax(0, 1fr) auto')
    expect(screen.queryByRole('button', { name: '⚠ long day' })).toBeNull()
    expect(screen.getByText('⚠ long day').getAttribute('title')).toMatch(/^Longer than 12 hours/)
    expect(screen.getByText(`“${LONG_NOTE}”`).style.textOverflow).toBe('ellipsis')
    expect(screen.queryByTestId('approvals-phone-notes')).toBeNull()
  })
})

describe('Approve pending hours on a phone', () => {
  const draw = () =>
    renderWithProviders(<PeopleHoursBulkApprovePendingModal pendingByCellMap={cells} onClose={() => {}} onApproved={() => {}} onError={() => {}} onShowToast={() => {}} />)

  it('reads as rows: the person leads, the hours end the line, and each session’s times are drawn', async () => {
    stubPhoneWidth(true)
    draw()
    await settle()
    const panel = screen.getByRole('dialog', { name: 'Approve pending hours' }).firstElementChild as HTMLElement
    expect(panel.hasAttribute('data-pay-window')).toBe(true)
    const table = panel.querySelector('table') as HTMLTableElement
    expect(table.hasAttribute('data-phone-stack')).toBe(true)
    const cellsOf = Array.from(table.querySelectorAll('tbody td'))
    expect(cellsOf.find((td) => td.getAttribute('data-cell') === 'title')?.textContent).toContain('Ada Example')
    expect(cellsOf.find((td) => td.getAttribute('data-cell') === 'end')?.textContent).toBe('+17.50 h')
    expect(cellsOf.find((td) => td.getAttribute('data-label') === 'Day')).toBeTruthy()
    const lines = (table.querySelector('[data-session-lines]')?.textContent ?? '').split('\n')
    expect(lines).toHaveLength(2)
    expect(lines.every((line) => line.includes('–') && line.endsWith('No job/bid'))).toBe(true)
  })

  it('a desk draws the table as it did, the times on hover', async () => {
    stubPhoneWidth(false)
    draw()
    await settle()
    const table = document.querySelector('table') as HTMLTableElement
    expect(table.querySelector('[data-session-lines]')).toBeNull()
    expect(table.querySelector('td[data-cell="whole"]')).toBeNull()
    expect(table.querySelector('td[title]')?.getAttribute('title')).toContain('No job/bid')
  })
})

describe('a cell’s pending sessions on a phone', () => {
  function draw(canApprove: boolean) {
    const anchor = document.createElement('button')
    document.body.appendChild(anchor)
    return renderWithProviders(
      <PeopleHoursPendingCellPopover
        entry={entry}
        anchorEl={anchor}
        authUserId="viewer"
        canApprove={canApprove}
        canReject
        onClose={() => {}}
        onChanged={() => {}}
        onError={() => {}}
        onShowToast={() => {}}
        onOpenInMyTime={() => {}}
      />,
    )
  }
  const width = window.innerWidth
  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
  })

  it('carries the mark, fits a screen narrower than itself, and says why its button is dead', async () => {
    stubPhoneWidth(true)
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 300 })
    draw(false)
    await settle()
    const box = screen.getByRole('dialog', { name: /^Pending sessions for Ada Example/ })
    expect(box.hasAttribute('data-pay-window')).toBe(true)
    expect(box.style.width).toBe('288px')
    expect(screen.getByTestId('pending-cell-dead-reason').textContent).toBe('You don’t have permission to approve clock sessions.')
  })

  it('a desk draws it 320 px wide with the reason on hover', async () => {
    stubPhoneWidth(false)
    draw(false)
    await settle()
    const box = screen.getByRole('dialog', { name: /^Pending sessions for Ada Example/ })
    expect(box.style.width).toBe('320px')
    expect(screen.queryByTestId('pending-cell-dead-reason')).toBeNull()
  })
})
