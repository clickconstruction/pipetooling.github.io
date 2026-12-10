// @vitest-environment jsdom
/**
 * The My Time day editor, the bids of the day (punch list #469, step 3). Above the timeline the editor draws the
 * list the person kept as the sentence and labels People → Hours draws. It makes one read of the kept rows, draws
 * nothing when none came back, makes no read on a person's own day when their role does not work on bids, and a
 * pressed label has no door to the bid. Under a session that is spread it lists the quiet stretches, and on the
 * person's own day of the last seven a line is a press that says where the stretch went (punch list #475, pick 3).
 * Every person, bid and time here is made up.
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
const said = vi.hoisted(() => ({ fetch: vi.fn(async (): Promise<unknown[]> => []), save: vi.fn() }))
vi.mock('../../lib/clock/bidDaySaidIo', () => ({ fetchSaidStretches: said.fetch, saveSaidStretch: said.save }))
// The company's today, two days after the made-up day, so the day is one a person may still change.
const clock = vi.hoisted(() => ({ today: '2026-10-08' }))
vi.mock('../../utils/dateUtils', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../utils/dateUtils')>()), todayYmdInAppTz: () => clock.today }))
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
  said.fetch.mockReset()
  said.fetch.mockResolvedValue([])
  said.save.mockReset()
  clock.today = '2026-10-08'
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
    expect(text).toContain('2 bids. Seen 15 min of 2 h. The other 1 h 45 m is likely time.')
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
    expect(container.querySelector('[data-label-detail]')?.textContent).toContain('Likely 40 min in all. 30 min of that is quiet time. A quiet stretch goes to the bid opened next.')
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
    expect(text).toContain('1 bid. Seen 5 min of 2 h.')
    // No quiet time went to a bid, so the day does not say the rule.
    expect(container.querySelector('[data-quiet-rule]')).toBeNull()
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

  describe('the quiet stretches, and the press that says where one went (punch list #475, pick 3)', () => {
    const secs = (hm: string) => Date.parse(`${DAY}T${hm}:00Z`) / 1000
    // Two bids in a two-hour office session: the first seen 14:30 to 14:40, the second 15:30 to 15:35.
    const kept = () => [
      { ...keptRow('b1', 4), seen: [[secs('14:30'), 300], [secs('14:35'), 300]] },
      { ...keptRow('b2', 0), seen: [[secs('15:30'), 300]] },
    ]
    const lines = (container: HTMLElement) => [...container.querySelectorAll('[data-quiet-line]')].map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
    const mount = (props: { userId?: string; editingSelf?: boolean } = {}) =>
      renderWithProviders(<MyTimeDayBids userId={props.userId ?? 'u-dana'} editingSelf={props.editingSelf ?? true} sessions={[session('s1', '14:00', '16:00')]} />)

    it('says the rule once for a day in two sessions, and the line under the heading on the first list alone (the owner, 2026-12-10)', async () => {
      fetchKept.mockResolvedValue([
        { ...keptRow('b1', 4), seen: [[secs('14:30'), 300], [secs('17:30'), 300]] },
        { ...keptRow('b2', 0), seen: [[secs('15:30'), 300]] },
      ])
      said.fetch.mockResolvedValue([])
      const { container } = renderWithProviders(
        <MyTimeDayBids userId="u-dana" editingSelf sessions={[session('s1', '14:00', '16:00'), session('s2', '17:00', '18:00')]} />,
      )
      await waitFor(() => expect(container.querySelectorAll('[data-quiet-lines]').length).toBe(2))
      const box = container.querySelector('[data-my-time-day-bids]') as HTMLElement
      const text = box.textContent ?? ''
      expect(text.split('A quiet stretch goes to the bid opened next.').length - 1).toBe(1)
      // It is the first thing in the box, above the first session's line.
      expect(box.firstElementChild?.hasAttribute('data-quiet-rule')).toBe(true)
      expect(box.firstElementChild?.textContent).toBe('A quiet stretch goes to the bid opened next.')
      // Each session's line is the short one.
      const sentences = [...box.querySelectorAll('[data-session-bid-labels]')].map((el) => el.firstElementChild?.textContent ?? '')
      expect(sentences).toEqual(['2 bids. Seen 10 min of 2 h. The other 1 h 50 m is likely time.', '1 bid. Seen 5 min of 1 h. The other 55 min is likely time.'])
      // Two lists, each with its heading, and one line under a heading.
      expect(text.split('Where the quiet time went').length - 1).toBe(2)
      expect(box.querySelectorAll('[data-quiet-caption]').length).toBe(1)
      expect(box.querySelector('[data-quiet-lines]')?.querySelector('[data-quiet-caption]')?.textContent).toBe(
        'Quiet time is time on the clock with no bid open in Bids. Change a line that went somewhere else.',
      )
    })

    it('lists each quiet stretch with the bid the app guessed, and a press to change it', async () => {
      fetchKept.mockResolvedValue(kept())
      said.fetch.mockResolvedValue([])
      const { container } = mount()
      await waitFor(() => expect(container.querySelector('[data-quiet-lines]')).toBeTruthy())
      expect(said.fetch).toHaveBeenCalledWith(['u-dana'], DAY, DAY)
      expect(lines(container)).toEqual([
        '30 min on B901 · ZZ Test Medical Office guess Change',
        '50 min on B902 · ZZ Test Warehouse guess Change',
        '25 min on B902 · ZZ Test Warehouse guess Change',
      ])
      // The length and the bid are values, drawn apart from the words.
      expect([...container.querySelectorAll('[data-quiet-lines] [data-value="worked-out"]')].map((el) => el.textContent)).toEqual(
        expect.arrayContaining(['30 min', 'B901 · ZZ Test Medical Office', '50 min']),
      )
    })

    it('saves the bid the person picks for a stretch, then reads the day again and draws it as said', async () => {
      fetchKept.mockResolvedValue(kept())
      said.fetch.mockResolvedValueOnce([])
      said.fetch.mockResolvedValue([{ user_id: 'u-dana', work_date: DAY, from_at: `${DAY}T14:40:00Z`, to_at: `${DAY}T15:30:00Z`, bid_id: 'b1' }])
      said.save.mockResolvedValue(undefined)
      const { container } = mount()
      await waitFor(() => expect(container.querySelectorAll('[data-quiet-line]').length).toBe(3))
      fireEvent.click(container.querySelectorAll('[data-quiet-line] button')[1] as HTMLElement)
      const select = container.querySelector('[data-quiet-lines] select') as HTMLSelectElement
      // The choices are the bids of the day, then time on no bid.
      expect([...select.options].map((o) => o.textContent)).toEqual(['Pick one', 'B901 · ZZ Test Medical Office', 'B902 · ZZ Test Warehouse', 'Not on a bid'])
      fireEvent.change(select, { target: { value: 'b1' } })
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
      await waitFor(() => expect(said.save).toHaveBeenCalledTimes(1))
      expect(said.save).toHaveBeenCalledWith({
        p_work_date: DAY,
        p_from: `${DAY}T14:40:00.000Z`,
        p_to: `${DAY}T15:30:00.000Z`,
        p_say: 'bid',
        p_bid: 'b1',
      })
      await waitFor(() => expect(container.querySelector('[data-quiet-line="said"]')).toBeTruthy())
      expect(lines(container)[1]).toBe('50 min on B901 · ZZ Test Medical Office said')
      const chips = [...container.querySelectorAll('[data-label-kind]')].map((el) => el.textContent ?? '')
      expect(chips.find((c) => c.includes('ZZ Test Medical Office'))).toContain('seen 10 min · said 50 min · likely 1 h 30 m')
      expect(chips.find((c) => c.includes('ZZ Test Warehouse'))).toContain('seen 5 min · likely 30 min')
      expect(container.querySelectorAll('[data-said-block="bid"]').length).toBe(1)
      expect(container.querySelector('[data-my-time-day-bids]')?.textContent).toContain('50 min of it was placed by hand.')
    })

    it('marks a stretch as not on a bid, and hands a stretch back to the guess', async () => {
      fetchKept.mockResolvedValue(kept())
      said.fetch.mockResolvedValue([{ user_id: 'u-dana', work_date: DAY, from_at: `${DAY}T14:40:00Z`, to_at: `${DAY}T15:30:00Z`, bid_id: null }])
      said.save.mockResolvedValue(undefined)
      const { container } = mount()
      await waitFor(() => expect(container.querySelector('[data-quiet-line="said"]')).toBeTruthy())
      expect(lines(container)[1]).toBe('50 min on Not on a bid said')
      expect(container.querySelectorAll('[data-said-block="none"]').length).toBe(1)
      expect(container.querySelector('[data-my-time-day-bids]')?.textContent).toContain('50 min was marked as not on a bid.')
      fireEvent.click(container.querySelector('[data-quiet-line="said"] button') as HTMLElement)
      fireEvent.click(screen.getByRole('button', { name: "Back to the app's guess" }))
      await waitFor(() => expect(said.save).toHaveBeenCalledTimes(1))
      expect(said.save).toHaveBeenCalledWith({ p_work_date: DAY, p_from: `${DAY}T14:40:00.000Z`, p_to: `${DAY}T15:30:00.000Z`, p_say: 'guess', p_bid: null })
    })

    it('shows the reason under the field when the save is refused, and keeps the line as it was', async () => {
      fetchKept.mockResolvedValue(kept())
      said.fetch.mockResolvedValue([])
      said.save.mockRejectedValue({ message: 'A day can be changed for seven days.', code: 'P0001' })
      const { container } = mount()
      await waitFor(() => expect(container.querySelectorAll('[data-quiet-line]').length).toBe(3))
      fireEvent.click(container.querySelectorAll('[data-quiet-line] button')[0] as HTMLElement)
      fireEvent.change(container.querySelector('[data-quiet-lines] select') as HTMLSelectElement, { target: { value: 'none' } })
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
      await waitFor(() => expect(container.querySelector('[data-quiet-lines]')?.textContent).toContain('A day can be changed for seven days.'))
      expect(said.fetch).toHaveBeenCalledTimes(1)
    })

    it('only reads on another person’s day, and says why', async () => {
      fetchKept.mockResolvedValue(kept().map((r) => ({ ...r, user_id: 'u-other' })))
      said.fetch.mockResolvedValue([])
      const { container } = mount({ userId: 'u-other', editingSelf: false })
      await waitFor(() => expect(container.querySelector('[data-quiet-lines]')).toBeTruthy())
      expect(container.querySelectorAll('[data-quiet-lines] button').length).toBe(0)
      expect(container.querySelector('[data-quiet-lines]')?.textContent).toContain('Only the person can say where their own quiet time went.')
      expect(lines(container)[0]).toBe('30 min on B901 · ZZ Test Medical Office guess')
    })

    it('only reads on a day older than seven days', async () => {
      clock.today = '2026-10-20'
      fetchKept.mockResolvedValue(kept())
      said.fetch.mockResolvedValue([])
      const { container } = mount()
      await waitFor(() => expect(container.querySelector('[data-quiet-lines]')).toBeTruthy())
      expect(container.querySelectorAll('[data-quiet-lines] button').length).toBe(0)
      expect(container.querySelector('[data-quiet-lines]')?.textContent).toContain('A day can be changed for 7 days. This one is older.')
    })

    it('lists nothing under a session that is not spread', async () => {
      fetchKept.mockResolvedValue(kept())
      said.fetch.mockResolvedValue([])
      const field = { ...session('s1', '14:00', '16:00'), job_ledger_id: 'job-in-the-field' }
      const { container } = renderWithProviders(<MyTimeDayBids userId="u-dana" editingSelf sessions={[field]} />)
      await waitFor(() => expect(container.querySelector('[data-bid-day-bar]')).toBeTruthy())
      expect(container.querySelector('[data-quiet-lines]')).toBeNull()
    })
  })
})
