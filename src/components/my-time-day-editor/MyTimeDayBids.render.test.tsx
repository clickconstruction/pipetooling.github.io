// @vitest-environment jsdom
/**
 * The My Time day editor, the bids of the day (punch list #469, step 3). Above the timeline the editor draws the
 * list the person kept as the sentence and labels People → Hours draws. It makes one read of the kept rows, draws
 * nothing when none came back, makes no read on a person's own day when their role does not work on bids, and a
 * pressed label has no door to the bid. Every person, bid and time here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { DayEditorSession } from '../../lib/myTimeDayTimeline'
import { MyTimeDayBids } from './MyTimeDayBids'

const auth = vi.hoisted(() => ({ role: 'estimator' as string }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-dana' }, role: auth.role }) }))

const DAY = '2026-10-06'
const fetchKept = vi.hoisted(() => vi.fn())

vi.mock('../../lib/clock/bidDayLabelsIo', () => ({
  fetchKeptBidDays: fetchKept,
  fetchBidLabelNames: async () => [
    { id: 'b1', bid_number: '901', project_name: 'ZZ Test Medical Office', service_type_id: null },
    { id: 'b2', bid_number: '902', project_name: 'ZZ Test Warehouse', service_type_id: null },
  ],
}))
vi.mock('../../lib/bids/bidJobsOpenedIo', () => ({ loadJobsOpenedFromBids: async () => [] }))
vi.mock('../../lib/overheadOfficeJobSettings', () => ({ fetchOverheadOfficeJobLedgerIdFromAppSettings: async () => 'job-office' }))

function session(id: string, inHm: string, outHm: string): DayEditorSession {
  return {
    id,
    clocked_in_at: `${DAY}T${inHm}:00Z`,
    clocked_out_at: `${DAY}T${outHm}:00Z`,
    work_date: DAY,
    notes: 'a typed note',
    job_ledger_id: 'job-office',
    bid_id: null,
    approved_at: null,
    origin: 'user_punch',
    salary_segment_index: null,
  }
}

const keptRow = (bidId: string, changes: number) => ({
  user_id: 'u-dana',
  work_date: DAY,
  bid_id: bidId,
  state: 'kept',
  source: 'app',
  seen_seconds: 900,
  tabs: ['pricing'],
  changes,
})

afterEach(() => {
  cleanup()
  fetchKept.mockReset()
  auth.role = 'estimator'
})

describe('MyTimeDayBids, the bids of the day in the day editor', () => {
  it('draws the kept list as the sentence and the labels, with one read of the day', async () => {
    fetchKept.mockResolvedValue([keptRow('b1', 4), keptRow('b2', 0)])
    const one = [session('s1', '14:00', '16:00')]
    const { container, rerender } = renderWithProviders(<MyTimeDayBids userId="u-dana" editingSelf sessions={one} />)
    await waitFor(() => expect(container.querySelector('[data-my-time-day-bids]')).toBeTruthy())
    expect(fetchKept).toHaveBeenCalledTimes(1)
    expect(fetchKept).toHaveBeenCalledWith(['u-dana'], DAY, DAY)
    const text = container.querySelector('[data-my-time-day-bids]')?.textContent ?? ''
    expect(text).toContain('2 bids')
    expect(text).toContain('ZZ Test Medical Office')
    expect(text).toContain('ZZ Test Warehouse')
    // The timeline shows the typed note already.
    expect(text).not.toContain('a typed note')
    // A new list of the same sessions is not a new read.
    rerender(<MyTimeDayBids userId="u-dana" editingSelf sessions={[session('s1', '14:00', '16:00')]} />)
    expect(fetchKept).toHaveBeenCalledTimes(1)
  })

  it('a pressed label says what was done and has no door to the bid', async () => {
    fetchKept.mockResolvedValue([keptRow('b1', 4)])
    const { container } = renderWithProviders(<MyTimeDayBids userId="u-dana" editingSelf sessions={[session('s1', '14:00', '16:00')]} />)
    await waitFor(() => expect(container.querySelector('[data-label-kind]')).toBeTruthy())
    fireEvent.click(container.querySelector('[data-label-kind]') as HTMLElement)
    expect(container.querySelector('[data-label-detail]')?.textContent).toContain('4 changes')
    expect(screen.queryByText(/Open the bid/)).toBeNull()
  })

  it('spreads the whole office session over its bids: both times on a label, and the likely time on the bar (punch list #475)', async () => {
    const secs = (hm: string) => Date.parse(`${DAY}T${hm}:00Z`) / 1000
    fetchKept.mockResolvedValue([
      { ...keptRow('b1', 4), seen: [[secs('14:30'), 300], [secs('14:35'), 300]] },
      { ...keptRow('b2', 0), seen: [[secs('15:30'), 300]] },
    ])
    const { container } = renderWithProviders(<MyTimeDayBids userId="u-dana" editingSelf sessions={[session('s1', '14:00', '16:00')]} />)
    await waitFor(() => expect(container.querySelector('[data-bid-day-bar]')).toBeTruthy())
    const text = container.querySelector('[data-my-time-day-bids]')?.textContent ?? ''
    expect(text).toContain('Seen in Bids for 15 minutes of 2h. The other 1 hour 45 minutes is likely time. A quiet stretch goes to the bid opened next.')
    // The first bid has the time up to its last touch. The second has the rest, to the clock out.
    const chips = [...container.querySelectorAll('[data-label-kind]')].map((el) => el.textContent ?? '')
    expect(chips.find((c) => c.includes('ZZ Test Medical Office'))).toContain('seen 10 min · likely 40 min')
    expect(chips.find((c) => c.includes('ZZ Test Warehouse'))).toContain('seen 5 min · likely 1 h 20 m')
    // The two times are values, drawn apart from the words.
    expect([...container.querySelectorAll('[data-label-kind] [data-value="worked-out"]')].map((el) => el.textContent)).toEqual(
      expect.arrayContaining(['10 min', '40 min', '5 min', '1 h 20 m']),
    )
    expect(container.querySelectorAll('[data-likely-block]').length).toBe(3)
    fireEvent.click(container.querySelector('[data-label-kind]') as HTMLElement)
    expect(container.querySelector('[data-label-detail]')?.textContent).toContain('Likely 40 min in all. 30 min of that is quiet time.')
  })

  it('spreads nothing on a session clocked onto a job in the field', async () => {
    const secs = (hm: string) => Date.parse(`${DAY}T${hm}:00Z`) / 1000
    fetchKept.mockResolvedValue([{ ...keptRow('b1', 4), seen: [[secs('14:30'), 300]] }])
    const field = { ...session('s1', '14:00', '16:00'), job_ledger_id: 'job-in-the-field' }
    const { container } = renderWithProviders(<MyTimeDayBids userId="u-dana" editingSelf sessions={[field]} />)
    await waitFor(() => expect(container.querySelector('[data-bid-day-bar]')).toBeTruthy())
    expect(container.querySelectorAll('[data-likely-block]').length).toBe(0)
    const text = container.querySelector('[data-my-time-day-bids]')?.textContent ?? ''
    expect(text).not.toContain('likely')
    expect(text).toContain('Seen in Bids for 5 minutes of 2h.')
  })

  it('draws nothing on a day that kept no list', async () => {
    fetchKept.mockResolvedValue([])
    const { container } = renderWithProviders(<MyTimeDayBids userId="u-dana" editingSelf sessions={[session('s1', '14:00', '16:00')]} />)
    await waitFor(() => expect(fetchKept).toHaveBeenCalledTimes(1))
    expect(container.querySelector('[data-my-time-day-bids]')).toBeNull()
  })

  it('makes no read on a person’s own day when their role does not work on bids', async () => {
    auth.role = 'subcontractor'
    fetchKept.mockResolvedValue([keptRow('b1', 4)])
    const { container } = renderWithProviders(<MyTimeDayBids userId="u-dana" editingSelf sessions={[session('s1', '14:00', '16:00')]} />)
    await Promise.resolve()
    expect(fetchKept).not.toHaveBeenCalled()
    expect(container.querySelector('[data-my-time-day-bids]')).toBeNull()
  })

  it('reads another person’s day whatever the reader’s role, and the table decides what comes back', async () => {
    auth.role = 'subcontractor'
    fetchKept.mockResolvedValue([])
    renderWithProviders(<MyTimeDayBids userId="u-other" editingSelf={false} sessions={[session('s1', '14:00', '16:00')]} />)
    await waitFor(() => expect(fetchKept).toHaveBeenCalledWith(['u-other'], DAY, DAY))
  })
})
