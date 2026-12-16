// @vitest-environment jsdom
/**
 * The day's list of bids at Done for the day (punch list #473, step 4). Nothing is read until it is asked. A day
 * that holds a bid draws the clock out's list in a window with one press that keeps it. A day with no bid and a
 * read that fails draw nothing and end the ask. Every bid here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders, SMOKE_AUTH_USER_ID } from '../../test/renderSmokeMocks'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { DoneForTheDayBidDay } from './DoneForTheDayBidDay'

const h = vi.hoisted(() => ({ fetchDay: vi.fn(), saveDay: vi.fn(), boardPicks: [] as Array<{ id: string; bid_number: string; project_name: string }> }))

vi.mock('../../lib/clock/bidDayIo', () => ({ fetchMyBidDay: h.fetchDay, saveMyBidDay: h.saveDay }))
vi.mock('../../lib/bids/bidJobsOpenedIo', () => ({ loadJobsOpenedFromBids: async () => [] }))
vi.mock('../../lib/fetchWorkingBoardClockBidPicks', () => ({ fetchWorkingBoardClockBidPicks: async () => h.boardPicks }))

const B412 = '0b1d0000-0000-4000-8000-00000000b412'
const clockIn = new Date(Date.now() - 3 * 60 * 60 * 1000)
const at = (minutes: number) => new Date(Math.floor((clockIn.getTime() + minutes * 60_000) / 300_000) * 300_000).toISOString()
const emptyDay = {
  day: todayYmdInAppTz(),
  from: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
  to: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
  now: new Date().toISOString(),
  changes: [],
  beats: [],
  kept: [],
  sessions: [{ in: clockIn.toISOString(), out: at(120) }],
  bids: [],
}
const day = {
  ...emptyDay,
  changes: [{ bid_id: B412, at: at(30), own: 4, app: 0, tables: ['bid_pricing_assignments'] }],
  beats: [{ bid_id: B412, tab: 'pricing', at: at(30), seconds: 300 }],
  bids: [{ id: B412, bid_number: '412', project_name: 'ZZ Test Ridgeway Clinic', service_type_id: null }],
}

function draw(over: { asked?: boolean; role?: string; onClose?: () => void } = {}) {
  const onClose = over.onClose ?? vi.fn()
  renderWithProviders(<DoneForTheDayBidDay userId={SMOKE_AUTH_USER_ID} role={over.role ?? 'estimator'} prefixMap={{}} asked={over.asked ?? true} onClose={onClose} />)
  return onClose
}

afterEach(() => {
  cleanup()
  h.fetchDay.mockReset()
  h.saveDay.mockReset()
  h.boardPicks = []
})

describe('DoneForTheDayBidDay', () => {
  it('reads nothing and draws nothing until it is asked', () => {
    draw({ asked: false })
    expect(h.fetchDay).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('draws the day’s list in a window and keeps it with one press, then ends the ask', async () => {
    h.fetchDay.mockResolvedValue(day)
    h.saveDay.mockResolvedValue(1)
    const onClose = draw()
    const win = await screen.findByRole('dialog', { name: 'Your bids today' })
    expect(win.textContent).toContain('Your day is done and your time is stopped.')
    expect(screen.getByTestId('clock-out-bid-day')).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Keep my list · 1 bid' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    const [workDate, entries] = h.saveDay.mock.calls[0] as [string, Array<{ bid_id: string; state: string }>]
    expect(workDate).toBe(day.day)
    expect(entries.map((e) => `${e.bid_id}:${e.state}`)).toEqual([`${B412}:kept`])
  })

  it('closes without keeping, and says where the list can still be kept', async () => {
    h.fetchDay.mockResolvedValue(day)
    const onClose = draw()
    const win = await screen.findByRole('dialog', { name: 'Your bids today' })
    expect(win.textContent).toContain('You can keep it later on My time, under Your bids today.')
    fireEvent.click(screen.getByRole('button', { name: 'Close without keeping' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(h.saveDay).not.toHaveBeenCalled()
  })

  it('does not point at My time for a role whose My time has no list', async () => {
    h.fetchDay.mockResolvedValue(day)
    draw({ role: 'helpers' })
    const win = await screen.findByRole('dialog', { name: 'Your bids today' })
    expect(win.textContent).not.toContain('My time')
  })

  it('keeps the window open when the save fails, so the person can press again', async () => {
    h.fetchDay.mockResolvedValue(day)
    h.saveDay.mockRejectedValue(new Error('the day is closed'))
    const onClose = draw()
    await screen.findByRole('dialog', { name: 'Your bids today' })
    fireEvent.click(screen.getByRole('button', { name: 'Keep my list · 1 bid' }))
    await waitFor(() => expect(h.saveDay).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Keep my list · 1 bid' })).toBeTruthy())
    expect(onClose).not.toHaveBeenCalled()
  })

  it('draws nothing and ends the ask for a day with no bid', async () => {
    h.fetchDay.mockResolvedValue(emptyDay)
    const onClose = draw({ role: 'helpers' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // Finding 866: the clock out draws an estimator its list on an empty day, beside the note it asks for. This window
  // has no note, so an empty list here is a dead press and nothing else.
  it('draws nothing for an estimator whose day holds no bid', async () => {
    h.fetchDay.mockResolvedValue(emptyDay)
    const onClose = draw({ role: 'estimator' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('draws nothing for that day with a bid on the board either: My time adds a bid the app missed', async () => {
    h.fetchDay.mockResolvedValue(emptyDay)
    h.boardPicks = [{ id: B412, bid_number: '412', project_name: 'ZZ Test Ridgeway Clinic' }]
    const onClose = draw({ role: 'estimator' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('draws the window for a bid that was only opened, so it can be ticked onto the list', async () => {
    h.fetchDay.mockResolvedValue({ ...day, changes: [] })
    const onClose = draw({ role: 'helpers' })
    const win = await screen.findByRole('dialog', { name: 'Your bids today' })
    expect(win.textContent).toContain('Opened, nothing changed')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('draws nothing and ends the ask when the day cannot be read', async () => {
    h.fetchDay.mockRejectedValue(new Error('offline'))
    const onClose = draw()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Escape and a press outside the window close it', async () => {
    h.fetchDay.mockResolvedValue(day)
    const onClose = draw()
    const win = await screen.findByRole('dialog', { name: 'Your bids today' })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(win.parentElement!)
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
