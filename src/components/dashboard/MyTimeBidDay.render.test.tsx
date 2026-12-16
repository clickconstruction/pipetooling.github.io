// @vitest-environment jsdom
/**
 * The bids of today on My Time, for the person (punch list #469, step 3). Closed until pressed, it reads the day
 * when it opens, draws the clock-out list and keeps it with one press. Only the person's own section draws it, and
 * only for a role that works on bids. Every bid here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders, SMOKE_AUTH_USER_ID } from '../../test/renderSmokeMocks'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { MyTimeBidDay } from './MyTimeBidDay'

const h = vi.hoisted(() => ({ role: 'estimator', fetchDay: vi.fn(), saveDay: vi.fn() }))

vi.mock('../../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../../test/renderSmokeMocks')
  const useAuth = () => makeUseAuthValue({ role: h.role })
  return { useAuth, useOptionalAuth: useAuth }
})
vi.mock('../../lib/clock/bidDayIo', () => ({ fetchMyBidDay: h.fetchDay, saveMyBidDay: h.saveDay }))
vi.mock('../../lib/bids/bidJobsOpenedIo', () => ({ loadJobsOpenedFromBids: async () => [] }))
vi.mock('../../lib/fetchWorkingBoardClockBidPicks', () => ({ fetchWorkingBoardClockBidPicks: async () => [] }))

const B412 = '0b1d0000-0000-4000-8000-00000000b412'
const B431 = '0b1d0000-0000-4000-8000-00000000b431'
const clockIn = new Date(Date.now() - 3 * 60 * 60 * 1000)
const at = (minutes: number) => new Date(Math.floor((clockIn.getTime() + minutes * 60_000) / 300_000) * 300_000).toISOString()
const day = {
  day: todayYmdInAppTz(),
  from: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
  to: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
  now: new Date().toISOString(),
  changes: [{ bid_id: B412, at: at(30), own: 4, app: 0, tables: ['bid_pricing_assignments'] }],
  beats: [
    { bid_id: B412, tab: 'pricing', at: at(30), seconds: 300 },
    { bid_id: B431, tab: 'counts', at: at(90), seconds: 300 },
  ],
  kept: [],
  sessions: [{ in: clockIn.toISOString(), out: null }],
  bids: [
    { id: B412, bid_number: '412', project_name: 'ZZ Test Ridgeway Clinic', service_type_id: null },
    { id: B431, bid_number: '431', project_name: 'ZZ Test Orchard School', service_type_id: null },
  ],
}

afterEach(() => {
  cleanup()
  h.role = 'estimator'
  h.fetchDay.mockReset()
  h.saveDay.mockReset()
})

describe('MyTimeBidDay', () => {
  it('makes no read until it is opened, then draws the day and keeps the list', async () => {
    h.fetchDay.mockResolvedValue(day)
    h.saveDay.mockResolvedValue(1)
    renderWithProviders(<MyTimeBidDay userId={SMOKE_AUTH_USER_ID} />)
    expect(h.fetchDay).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /Your bids today/ }))
    await waitFor(() => expect(screen.getByTestId('clock-out-bid-day')).toBeTruthy())
    expect(h.fetchDay).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Keep my list · 1 bid' }))
    await waitFor(() => expect(h.saveDay).toHaveBeenCalledTimes(1))
    const [workDate, entries] = h.saveDay.mock.calls[0] as [string, Array<{ bid_id: string; state: string }>]
    expect(workDate).toBe(day.day)
    expect(entries.map((e) => `${e.bid_id}:${e.state}`)).toEqual([`${B412}:kept`])
  })

  it('asks About how long? of a bid added by hand, opens on what was said, and keeps the press (punch list #475)', async () => {
    const B420 = '0b1d0000-0000-4000-8000-00000000b420'
    h.fetchDay.mockResolvedValue({
      ...day,
      kept: [{ bid_id: B420, state: 'kept', source: 'person', saved_at: at(100), said_seconds: 1800 }],
      bids: [...day.bids, { id: B420, bid_number: '420', project_name: 'ZZ Test Mill Street', service_type_id: null }],
    })
    h.saveDay.mockResolvedValue(2)
    renderWithProviders(<MyTimeBidDay userId={SMOKE_AUTH_USER_ID} />)
    fireEvent.click(screen.getByRole('button', { name: /Your bids today/ }))
    await waitFor(() => expect(screen.getByTestId('clock-out-bid-day')).toBeTruthy())

    // One group, on the added bid alone: the bid the app saw is asked nothing.
    const groups = screen.getAllByRole('group', { name: /^About how long\?/ })
    expect(groups).toHaveLength(1)
    const group = groups[0] as HTMLElement
    expect(group.getAttribute('aria-label')).toContain('ZZ Test Mill Street')
    const pressed = () => within(group).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['15 min', '30 min', '1 hour', '2 hours'])
    expect(pressed()).toEqual(['30 min'])

    fireEvent.click(within(group).getByRole('button', { name: '1 hour' }))
    expect(pressed()).toEqual(['1 hour'])

    fireEvent.click(screen.getByRole('button', { name: 'Keep my list · 2 bids' }))
    await waitFor(() => expect(h.saveDay).toHaveBeenCalledTimes(1))
    const [, entries] = h.saveDay.mock.calls[0] as [string, Array<{ bid_id: string; source: string; said_seconds: number | null }>]
    expect(entries.map((e) => [e.bid_id, e.source, e.said_seconds])).toEqual([
      [B412, 'app', null],
      [B420, 'person', 3600],
    ])
  })

  it('keeps the take-off of every kept bid: the press stays alive and says no bids (finding 1023)', async () => {
    // B431 was only opened, and was kept on the list earlier in the day. Nothing else is on the day.
    h.fetchDay.mockResolvedValue({
      ...day,
      changes: [],
      beats: [{ bid_id: B431, tab: 'counts', at: at(90), seconds: 300 }],
      kept: [{ bid_id: B431, state: 'kept', source: 'app', saved_at: at(100), said_seconds: null }],
    })
    h.saveDay.mockResolvedValue(0)
    renderWithProviders(<MyTimeBidDay userId={SMOKE_AUTH_USER_ID} />)
    fireEvent.click(screen.getByRole('button', { name: /Your bids today/ }))
    await screen.findByRole('button', { name: 'Keep my list · 1 bid' })

    fireEvent.click(screen.getByRole('checkbox', { name: /^Take off / }))
    const press = screen.getByRole('button', { name: 'Keep my list · no bids' }) as HTMLButtonElement
    expect(press.disabled).toBe(false)
    fireEvent.click(press)
    await waitFor(() => expect(h.saveDay).toHaveBeenCalledTimes(1))
    const [, entries] = h.saveDay.mock.calls[0] as [string, Array<{ bid_id: string; state: string }>]
    expect(entries.map((e) => `${e.bid_id}:${e.state}`)).toEqual([`${B431}:off`])
    expect(await screen.findByText('Your list for today is kept: no bid is on it.')).toBeTruthy()
  })

  it('leaves the press dead on a day whose bids were only opened and never kept', async () => {
    h.fetchDay.mockResolvedValue({ ...day, changes: [], beats: [{ bid_id: B431, tab: 'counts', at: at(90), seconds: 300 }] })
    renderWithProviders(<MyTimeBidDay userId={SMOKE_AUTH_USER_ID} />)
    fireEvent.click(screen.getByRole('button', { name: /Your bids today/ }))
    const press = (await screen.findByRole('button', { name: 'Keep my list' })) as HTMLButtonElement
    expect(press.disabled).toBe(true)
  })

  it('says so when the day cannot be read', async () => {
    h.fetchDay.mockRejectedValue(new Error('offline'))
    renderWithProviders(<MyTimeBidDay userId={SMOKE_AUTH_USER_ID} />)
    fireEvent.click(screen.getByRole('button', { name: /Your bids today/ }))
    await waitFor(() => expect(screen.getByText('Your day could not be read. Close this and open it again.')).toBeTruthy())
    expect(screen.queryByRole('button', { name: /Keep my list/ })).toBeNull()
  })

  it('draws nothing on someone else’s section, or for a role that does not work on bids', () => {
    const other = renderWithProviders(<MyTimeBidDay userId="someone-else" />)
    expect(other.container.textContent).toBe('')
    cleanup()
    h.role = 'helper'
    const crew = renderWithProviders(<MyTimeBidDay userId={SMOKE_AUTH_USER_ID} />)
    expect(crew.container.textContent).toBe('')
  })
})
