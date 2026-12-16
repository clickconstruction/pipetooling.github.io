// @vitest-environment jsdom
/**
 * The clock-in question (punch list #504, PR 2): a clock-in place away from the job opens the sheet, a tap saves one
 * of four answers, and a place on the lot, a guessed place or a failed read asks nobody. Made-up points.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { publishClockInPlace } from '../../lib/clock/clockInPlaceBus'
import type { PressAwayAskIo } from '../../lib/clock/pressAwayAskIo'
import { ClockInAwayAsk } from './ClockInAwayAsk'

const JOB = { lat: 35.0, lng: -76.6 }
const SUPPLY_HOUSE = { lat: 35.058, lng: -76.6 } // about 4 miles north
const ON_LOT = { lat: 35.001, lng: -76.6 }

type Fake = PressAwayAskIo & { saveAnswer: ReturnType<typeof vi.fn>; loadFacts: ReturnType<typeof vi.fn> }
function fakeIo(set: Partial<PressAwayAskIo> = {}): Fake {
  return {
    loadOffLotMiles: vi.fn(() => Promise.resolve(0.25)),
    loadFacts: vi.fn(() => Promise.resolve({ jobPoint: JOB, open: true, answered: false })),
    saveAnswer: vi.fn(() => Promise.resolve()),
    ...set,
  } as Fake
}

async function say(place: Parameters<typeof publishClockInPlace>[0]) {
  await act(async () => {
    publishClockInPlace(place)
    await Promise.resolve()
  })
}

afterEach(() => cleanup())

describe('ClockInAwayAsk', () => {
  it('draws nothing until a clock-in place comes', () => {
    renderWithProviders(<ClockInAwayAsk io={fakeIo()} />)
    expect(screen.queryByTestId('clock-in-away-ask')).toBeNull()
  })

  it('asks where the person is when the place is away from the job, and saves the tap', async () => {
    const io = fakeIo()
    renderWithProviders(<ClockInAwayAsk io={io} />)
    await say({ sessionId: 'sess-1', ...SUPPLY_HOUSE, source: 'gps', accuracyMeters: 20 })
    await waitFor(() => expect(screen.getByTestId('clock-in-away-question').textContent).toBe('You are 4 miles from the job. Where are you?'))
    expect(io.loadFacts).toHaveBeenCalledWith('sess-1')
    expect(screen.getByTestId('clock-in-away-supply_house').textContent).toBe('At the supply house')
    expect(screen.getByTestId('clock-in-away-shop').textContent).toBe('At the shop')
    expect(screen.getByTestId('clock-in-away-on_my_way').textContent).toBe('On my way')
    expect(screen.getByTestId('clock-in-away-elsewhere').textContent).toBe('Somewhere else')
    fireEvent.click(screen.getByTestId('clock-in-away-supply_house'))
    await waitFor(() => expect(io.saveAnswer).toHaveBeenCalledWith('sess-1', 'supply_house'))
    await waitFor(() => expect(screen.queryByTestId('clock-in-away-ask')).toBeNull())
  })

  it('asks nobody on the lot, with a guessed place, with a place not sure enough, or on a job with no point', async () => {
    const io = fakeIo()
    renderWithProviders(<ClockInAwayAsk io={io} />)
    await say({ sessionId: 'sess-1', ...ON_LOT, source: 'gps' })
    await say({ sessionId: 'sess-2', ...SUPPLY_HOUSE, source: 'ip' })
    await say({ sessionId: 'sess-3', ...SUPPLY_HOUSE, source: 'gps', accuracyMeters: 2500 })
    io.loadFacts.mockImplementation(() => Promise.resolve({ jobPoint: null, open: true, answered: false }))
    await say({ sessionId: 'sess-4', ...SUPPLY_HOUSE, source: 'gps' })
    await waitFor(() => expect(io.loadFacts).toHaveBeenCalledTimes(4))
    expect(screen.queryByTestId('clock-in-away-ask')).toBeNull()
  })

  it('asks nobody about a press already answered or already clocked out, or when the read fails', async () => {
    const io = fakeIo({ loadFacts: vi.fn(() => Promise.resolve({ jobPoint: JOB, open: true, answered: true })) })
    renderWithProviders(<ClockInAwayAsk io={io} />)
    await say({ sessionId: 'sess-1', ...SUPPLY_HOUSE, source: 'gps' })
    io.loadFacts.mockImplementation(() => Promise.resolve({ jobPoint: JOB, open: false, answered: false }))
    await say({ sessionId: 'sess-2', ...SUPPLY_HOUSE, source: 'gps' })
    io.loadFacts.mockImplementation(() => Promise.resolve(null))
    await say({ sessionId: 'sess-3', ...SUPPLY_HOUSE, source: 'gps' })
    io.loadFacts.mockImplementation(() => Promise.reject(new Error('offline')))
    await say({ sessionId: 'sess-4', ...SUPPLY_HOUSE, source: 'gps' })
    await waitFor(() => expect(io.loadFacts).toHaveBeenCalledTimes(4))
    expect(screen.queryByTestId('clock-in-away-ask')).toBeNull()
  })

  it('keeps the sheet open with the reason when the save fails, so the person can tap again', async () => {
    const io = fakeIo({ saveAnswer: vi.fn(() => Promise.reject(new Error('No signal'))) })
    renderWithProviders(<ClockInAwayAsk io={io} />)
    await say({ sessionId: 'sess-1', ...SUPPLY_HOUSE, source: 'gps' })
    await waitFor(() => expect(screen.getByTestId('clock-in-away-ask')).toBeTruthy())
    fireEvent.click(screen.getByTestId('clock-in-away-shop'))
    await waitFor(() => expect(io.saveAnswer).toHaveBeenCalledWith('sess-1', 'shop'))
    await waitFor(() => expect(screen.getByTestId('clock-in-away-shop').textContent).toBe('At the shop'))
    expect(screen.getByTestId('clock-in-away-ask')).toBeTruthy()
  })

  it('moves with the Settings number', async () => {
    const io = fakeIo({ loadOffLotMiles: vi.fn(() => Promise.resolve(5)) })
    renderWithProviders(<ClockInAwayAsk io={io} />)
    await say({ sessionId: 'sess-1', ...SUPPLY_HOUSE, source: 'gps' })
    await waitFor(() => expect(io.loadFacts).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('clock-in-away-ask')).toBeNull()
  })
})
