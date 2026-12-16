// @vitest-environment jsdom
/**
 * Render smoke for My numbers (punch list #506): the section draws a seat's tiles under their names, each with its
 * number and its line, a press opens the number's page, and a seat with no tile draws nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import type { MyNumberPickRow } from '../../lib/dashboard/myNumbers'
import type { MyNumberSource, MyNumberSourceRead } from '../../lib/dashboard/myNumbersIo'

const io = vi.hoisted(() => ({
  picks: [] as MyNumberPickRow[],
  picksFail: false,
  reads: {} as Partial<Record<MyNumberSource, MyNumberSourceRead | Error>>,
  asked: [] as MyNumberSource[],
  saved: [] as MyNumberPickRow[][],
  saveFail: null as Error | null,
}))
const nav = vi.hoisted(() => ({ to: [] as string[] }))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('react-router-dom', async (orig) => ({ ...(await orig<typeof import('react-router-dom')>()), useNavigate: () => (to: string) => nav.to.push(to) }))
vi.mock('../../lib/dashboard/myNumbersIo', async (orig) => ({
  ...(await orig<typeof import('../../lib/dashboard/myNumbersIo')>()),
  loadMyNumberPicks: async () => {
    if (io.picksFail) throw new Error('no signal')
    return io.picks
  },
  loadPayApproved: async () => false,
  saveMyNumberPicks: async (_userId: string, write: MyNumberPickRow[]) => {
    if (io.saveFail) throw io.saveFail
    io.saved.push(write)
  },
  readMyNumberSource: async (source: MyNumberSource) => {
    io.asked.push(source)
    const read = io.reads[source]
    if (!read || read instanceof Error) throw read ?? new Error('not set')
    return read
  },
}))

import { DashboardMyNumbers } from './DashboardMyNumbers'
import { answeredReading, jobsWorkingReading, readyToBillReading } from '../../lib/dashboard/myNumbersRead'
import { bidsSentReading, fieldContributionReading, milestonesMadeReading, doneAsPlannedReading } from '../../lib/dashboard/myNumbersSpans'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

const tile = (key: string) => document.querySelector<HTMLElement>(`[data-my-number="${key}"]`)
const press = (sel: string) => fireEvent.click(document.querySelector<HTMLElement>(sel)!)
const drawn = () => [...document.querySelectorAll('[data-my-number]')].map((el) => el.getAttribute('data-my-number'))

beforeEach(() => {
  io.picks = []
  io.picksFail = false
  io.asked = []
  io.saved = []
  io.saveFail = null
  nav.to = []
  io.reads = {
    pipeline: { 'ready-to-bill': readyToBillReading({ count: 11, total: 48210 }), 'jobs-working': jobsWorkingReading({ count: 36, total: 0 }, { count: 4, total: 0 }) },
    messages: { 'answered-within-hour': answeredReading({ count: 9, of: 11, share: 9 / 11 }, { count: 5, of: 7, share: 5 / 7 }) },
  }
})

describe('My numbers on the Dashboard', () => {
  it('an office seat that never chose sees its three, each with its number and its line', async () => {
    const seen: boolean[] = []
    renderWithProviders(<DashboardMyNumbers userId="u1" role="assistant" onVisibleChange={(v) => seen.push(v)} />)
    await settle()
    expect(screen.getByTestId('dashboard-my-numbers')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'My numbers' })).toBeTruthy()
    expect([...document.querySelectorAll('[data-my-number]')].map((el) => el.getAttribute('data-my-number'))).toEqual(['ready-to-bill', 'jobs-working', 'answered-within-hour'])
    expect(tile('ready-to-bill')?.textContent).toContain('$48,210')
    expect(tile('ready-to-bill')?.textContent).toContain('11 jobs')
    expect(tile('ready-to-bill')?.getAttribute('data-my-number-tone')).toBe('flat')
    expect(tile('jobs-working')?.textContent).toContain('36')
    expect(tile('answered-within-hour')?.textContent).toContain('82%')
    expect(tile('answered-within-hour')?.textContent).toContain('up from 71% last week')
    expect(tile('answered-within-hour')?.getAttribute('data-my-number-tone')).toBe('good')
    // One read feeds both of the Pipeline's tiles.
    expect(io.asked.filter((s) => s === 'pipeline')).toHaveLength(1)
    expect(seen[seen.length - 1]).toBe(true)
  })

  it('an estimator sees Bids sent, Answered within the hour and Milestones made, each from its own read', async () => {
    io.reads.bids = { 'bids-sent': bidsSentReading({ now: { count: 12, dollars: 480_000 }, before: { count: 9, dollars: 300_000 } }) }
    io.reads.building = { 'milestones-made': milestonesMadeReading({ hit: 7, of: 9 }, { hit: 5, of: 9 }), 'done-as-planned': doneAsPlannedReading({ done: 8, of: 11 }, { done: 10, of: 11 }) }
    renderWithProviders(<DashboardMyNumbers userId="u1" role="estimator" />)
    await settle()
    expect([...document.querySelectorAll('[data-my-number]')].map((el) => el.getAttribute('data-my-number'))).toEqual(['answered-within-hour', 'bids-sent', 'milestones-made'])
    expect(tile('bids-sent')?.textContent).toContain('12')
    expect(tile('bids-sent')?.textContent).toContain('up from 9 four weeks earlier')
    expect(tile('bids-sent')?.textContent).toContain('$480K sent')
    expect(tile('milestones-made')?.textContent).toContain('78%')
    expect(tile('milestones-made')?.textContent).toContain('7 of 9')
    expect([...io.asked].sort()).toEqual(['bids', 'building', 'messages'])
    fireEvent.click(tile('bids-sent')!)
    fireEvent.click(tile('milestones-made')!)
    expect(nav.to).toEqual(['/bids?tab=bid-board', '/gc'])
  })

  it('the owner sees Field contribution in the Bridge’s short form, in grey while hours wait on approval', async () => {
    io.reads.bridge = { 'field-contribution': fieldContributionReading({ recentUsd: 41_512, beforeUsd: 38_240, waitingHours: 212 }) }
    renderWithProviders(<DashboardMyNumbers userId="u1" role="master_technician" />)
    await settle()
    expect(tile('field-contribution')?.textContent).toContain('$41.5k')
    expect(tile('field-contribution')?.textContent).toContain('212 hours wait on approval')
    expect(tile('field-contribution')?.getAttribute('data-my-number-tone')).toBe('flat')
    fireEvent.click(tile('field-contribution')!)
    expect(nav.to).toEqual(['/bridge'])
  })

  it('a press opens the page the number comes from', async () => {
    renderWithProviders(<DashboardMyNumbers userId="u1" role="assistant" />)
    await settle()
    fireEvent.click(tile('ready-to-bill')!)
    fireEvent.click(tile('answered-within-hour')!)
    expect(nav.to).toEqual(['/jobs?tab=stages&stagesSection=readyToBill', '/messages'])
  })

  it('draws a person’s own picks, and reads no source a tile does not need', async () => {
    io.picks = [{ button_key: 'my_number:answered-within-hour', visible: true }, { button_key: 'my_number:ready-to-bill', visible: false }]
    renderWithProviders(<DashboardMyNumbers userId="u1" role="controller" />)
    await settle()
    expect([...document.querySelectorAll('[data-my-number]')].map((el) => el.getAttribute('data-my-number'))).toEqual(['answered-within-hour'])
    expect(io.asked).toEqual(['messages'])
  })

  it('a read that fails says so on its own tiles with the reason, and the others stand', async () => {
    io.reads.pipeline = new Error('The Pipeline could not be read.')
    renderWithProviders(<DashboardMyNumbers userId="u1" role="assistant" />)
    await settle()
    expect(tile('ready-to-bill')?.getAttribute('data-my-number-status')).toBe('failed')
    expect(tile('ready-to-bill')?.textContent).toContain('Not read')
    expect(tile('ready-to-bill')?.textContent).toContain('The Pipeline could not be read.')
    expect(tile('answered-within-hour')?.getAttribute('data-my-number-status')).toBe('ready')
  })

  it('draws nothing for a helper, for a superintendent whose seat opens no number, or when the picks could not be read', async () => {
    const seen: boolean[] = []
    const { unmount } = renderWithProviders(<DashboardMyNumbers userId="u1" role="helpers" onVisibleChange={(v) => seen.push(v)} />)
    await settle()
    expect(screen.queryByTestId('dashboard-my-numbers')).toBeNull()
    expect(seen[seen.length - 1]).toBe(false)
    unmount()
    const second = renderWithProviders(<DashboardMyNumbers userId="u1" role="superintendent" />)
    await settle()
    expect(screen.queryByTestId('dashboard-my-numbers')).toBeNull()
    second.unmount()
    io.picksFail = true
    renderWithProviders(<DashboardMyNumbers userId="u1" role="assistant" />)
    await settle()
    expect(screen.queryByTestId('dashboard-my-numbers')).toBeNull()
    expect(io.asked).toEqual([])
  })

  it('Change opens the sheet, Take off saves and the tile goes, Add saves and the tile comes back reading only its own source', async () => {
    renderWithProviders(<DashboardMyNumbers userId="u1" role="assistant" />)
    await settle()
    expect(screen.queryByTestId('my-numbers-change')).toBeNull()
    press('[data-my-numbers-change]')
    expect(screen.getByTestId('my-numbers-change')).toBeTruthy()
    expect(document.querySelector('[data-my-numbers-count]')?.textContent).toBe('3 of 6')
    press('[data-my-number-take-off="answered-within-hour"]')
    await settle()
    // The first change writes the two that stay, so they stay, and marks the one that goes.
    expect(io.saved).toEqual([
      [
        { button_key: 'my_number:ready-to-bill', visible: true },
        { button_key: 'my_number:jobs-working', visible: true },
        { button_key: 'my_number:answered-within-hour', visible: false },
      ],
    ])
    expect(drawn()).toEqual(['ready-to-bill', 'jobs-working'])
    expect(document.querySelector('[data-my-numbers-count]')?.textContent).toBe('2 of 6')
    io.asked = []
    press('[data-my-number-add="answered-within-hour"]')
    await settle()
    expect(drawn()).toEqual(['ready-to-bill', 'jobs-working', 'answered-within-hour'])
    // The Pipeline's and the messages' reads were made once already. Neither is made again.
    expect(io.asked).toEqual([])
    press('[data-my-numbers-done]')
    expect(screen.queryByTestId('my-numbers-change')).toBeNull()
  })

  it('a person who took every number off keeps the card, with the way back to Change', async () => {
    const seen: boolean[] = []
    io.picks = [
      { button_key: 'my_number:ready-to-bill', visible: false },
      { button_key: 'my_number:jobs-working', visible: false },
      { button_key: 'my_number:answered-within-hour', visible: false },
    ]
    renderWithProviders(<DashboardMyNumbers userId="u1" role="assistant" onVisibleChange={(v) => seen.push(v)} />)
    await settle()
    expect(screen.getByTestId('dashboard-my-numbers')).toBeTruthy()
    expect(drawn()).toEqual([])
    expect(seen[seen.length - 1]).toBe(true)
    expect(document.querySelector('[data-empty-state]')?.textContent).toBe('No numbers yet. Change adds the first.')
    // Two presses say Change: the head's, and the empty line's own.
    expect(screen.getAllByRole('button', { name: 'Change' })).toHaveLength(2)
    press('[data-empty-state] button')
    expect(screen.getByTestId('my-numbers-change')).toBeTruthy()
    expect(document.querySelector('[data-my-numbers-count]')?.textContent).toBe('0 of 6')
  })

  it('a change that is not saved says its reason, and the tiles stand as they were', async () => {
    renderWithProviders(<DashboardMyNumbers userId="u1" role="assistant" />)
    await settle()
    press('[data-my-numbers-change]')
    io.saveFail = new Error('Your account is read only.')
    press('[data-my-number-take-off="jobs-working"]')
    await settle()
    expect(document.querySelector('[data-my-numbers-problem]')?.textContent).toContain('Your account is read only.')
    expect(drawn()).toEqual(['ready-to-bill', 'jobs-working', 'answered-within-hour'])
  })
})
