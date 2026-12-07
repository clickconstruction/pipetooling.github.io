// @vitest-environment jsdom
/**
 * People → Hours, the Pending window with a day's bids (punch list #488). A session whose day kept its list says
 * Bids · N beside the job's own words and draws the labels the Sessions list draws. Nothing the window had is gone:
 * the times, the job, Approve, View in My Time and the reject press. A day with no kept list reads as it always has.
 * Every person, bid and time here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { bidDayJobWords, buildSessionBidLabels, type BidDayKeptRow } from '../../lib/clock/bidDayLabels'
import type { SessionBidDay } from '../../hooks/useSessionsBidDay'
import type { PeopleHoursPendingCellEntry } from '../../lib/peopleHoursPendingByCell'
import type { ClockSessionRow } from '../../types/clockSessions'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})
vi.mock('../../hooks/useTypedStamps', () => ({
  useTypedStamps: () => ({ stamps: new Map(), reload: () => {} }),
}))

import { PeopleHoursPendingCellPopover } from './PeopleHoursPendingCellPopover'

const DAY = '2026-10-06'
const OFFICE_JOB = 'job-office'

const office = {
  id: 's-office',
  user_id: 'u-dana',
  clocked_in_at: `${DAY}T14:00:00Z`,
  clocked_out_at: `${DAY}T16:00:00Z`,
  work_date: DAY,
  notes: 'BP901 · ZZ Test Medical Office: 15 minutes, Pricing\nCalled the supplier back.',
  job_ledger_id: OFFICE_JOB,
  bid_id: null,
  approved_at: null,
  rejected_at: null,
  revoked_at: null,
  users: { name: 'Dana Sample' },
  jobs_ledger: { id: OFFICE_JOB, hcp_number: '000', job_name: 'ZZ Test Office', job_address: '' },
} as unknown as ClockSessionRow

const entry: PeopleHoursPendingCellEntry = {
  personName: 'Dana Sample',
  workDate: DAY,
  userId: 'u-dana',
  count: 1,
  pendingHours: 2,
  peopleHoursValue: 0,
  diffHours: 2,
  sessionIds: [office.id],
  sessions: [office],
}

const kept = (bidId: string, changes: number): BidDayKeptRow => ({ bidId, state: 'kept', source: 'app', seenSeconds: 900, tabs: ['pricing'], changes, seen: null })

/** The day as the page's read hands it: the kernel's own labels, so the window is tried on what it really gets. */
function dayOf(rows: BidDayKeptRow[]): (sessionId: string) => SessionBidDay | undefined {
  const names: Record<string, { number: string; name: string }> = {
    b1: { number: 'BP901', name: 'ZZ Test Medical Office' },
    b2: { number: 'BP902', name: 'ZZ Test Warehouse' },
  }
  const labels = buildSessionBidLabels({
    rows,
    sessions: [{ id: office.id, inMs: Date.parse(office.clocked_in_at), outMs: Date.parse(office.clocked_out_at ?? '') }],
    nowMs: Date.parse(`${DAY}T20:00:00Z`),
    nameOf: (bidId) => names[bidId] ?? { number: 'A bid', name: 'you cannot open' },
  })
  const mine = labels.get(office.id) ?? null
  const day: SessionBidDay = {
    labels: mine,
    typedNote: 'Called the supplier back.',
    jobWords: bidDayJobWords({ bids: mine?.labels.length ?? 0, onBid: false, jobId: OFFICE_JOB, officeJobId: OFFICE_JOB }),
  }
  return (sessionId) => (sessionId === office.id ? day : undefined)
}

function mount(bidDayOf?: (sessionId: string) => SessionBidDay | undefined) {
  const anchor = document.createElement('button')
  document.body.appendChild(anchor)
  const onOpenInMyTime = vi.fn()
  renderWithProviders(
    <PeopleHoursPendingCellPopover
      entry={entry}
      anchorEl={anchor}
      authUserId="viewer"
      canApprove
      canReject
      onClose={() => {}}
      onChanged={() => {}}
      onError={() => {}}
      onShowToast={() => {}}
      onOpenInMyTime={onOpenInMyTime}
      bidDayOf={bidDayOf}
    />,
  )
  return { onOpenInMyTime }
}

afterEach(() => cleanup())

describe('PeopleHoursPendingCellPopover, a day’s bids', () => {
  it('says Bids · N beside the job’s own words and draws a label a bid', async () => {
    mount(dayOf([kept('b1', 4), kept('b2', 0)]))
    await settle()
    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelector('[data-pending-bids]')?.textContent).toBe('Bids · 2')
    // The job's words are kept, not replaced.
    expect(dialog.textContent).toContain('ZZ Test Office')
    const labels = [...dialog.querySelectorAll('[data-label-kind]')]
    expect(labels[0]?.textContent).toContain('BP901')
    expect(labels[0]?.textContent).toContain('priced')
    // The label's kind draws its border: solid for a changed bid, dashed for one only opened (jsdom keeps no border).
    expect(labels.map((l) => l.getAttribute('data-label-kind'))).toEqual(['changed', 'opened'])
    // The window is narrow: the labels alone, with no sentence, bar or second copy of the note.
    expect(dialog.querySelector('[data-bid-day-bar]')).toBeNull()
    expect(dialog.querySelector('[data-typed-note]')).toBeNull()
    expect(dialog.textContent).not.toContain('Seen in Bids')
  })

  it('opens a bid on the Bid Board from its pressed label', async () => {
    mount(dayOf([kept('b1', 4)]))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /BP901/ }))
    const door = screen.getByRole('link', { name: 'Open the bid ›' })
    expect(door.getAttribute('href')).toBe('/bids?tab=bid-board&bidId=b1')
  })

  it('keeps every press the window had', async () => {
    const { onOpenInMyTime } = mount(dayOf([kept('b1', 4)]))
    await settle()
    expect(screen.getByRole('button', { name: 'Approve all (1)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reject session' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'View in My Time' }))
    expect(onOpenInMyTime).toHaveBeenCalledTimes(1)
  })

  it('reads as it always has on a day with no kept list', async () => {
    mount(() => undefined)
    await settle()
    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelector('[data-pending-bids]')).toBeNull()
    expect(dialog.querySelector('[data-session-bid-labels]')).toBeNull()
    expect(dialog.textContent).toContain('ZZ Test Office')
    expect(screen.getByRole('button', { name: 'Approve all (1)' })).toBeTruthy()
  })
})
