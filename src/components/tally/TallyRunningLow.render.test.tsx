// @vitest-environment jsdom
/**
 * The Tally's On site tab, Running low, with the office's own marks (punch list #503, call 2): a part at its mark is
 * listed with no Used press at all, the section is not drawn when nothing could be low, and a read of the marks that
 * fails leaves the list on the pace alone and says so.
 */
import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { Container, ContainerLine, Movement } from '../../lib/materials/onSite'
import type { PartLowMark } from '../../lib/materials/lowMark'
import { MARKS_NOT_READ } from '../../lib/materials/runningLow'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'helpers', user: { id: 'u1', email: 'mateo@example.com' }, profileName: 'Mateo' })
})
vi.mock('../../lib/materials/runningLowSettingIo', () => ({ fetchRunningLowDays: async () => 7, saveRunningLowDays: async (days: number) => days }))

import TallyRunningLow from './TallyRunningLow'

const NOW = new Date('2026-12-11T18:00:00Z')
const ago = (days: number): string => new Date(NOW.getTime() - days * 86_400_000).toISOString()

const box = { id: 'a2', jobId: 'j1', label: 'A2', kind: 'box', where: '', locationId: null, lat: null, lng: null, retiredAt: null, createdAt: ago(30) } as unknown as Container
const line = (partId: string | null, partName: string, onHand: number): ContainerLine => ({ containerId: 'a2', partKey: partId ? `id:${partId}` : `text:${partName.toLowerCase()}`, partId, partName, manufacturer: null, onHand, lastTouchedAt: ago(3), lastTouchedBy: 'Mateo', lastCountAt: null, lastCountBy: null, lastCountDiff: null, cannotFindSinceCount: 0 })
const usedRow = (id: string, partName: string, quantity: number, at: string): Movement => ({ id, jobId: 'j1', partId: null, partName, manufacturer: null, quantity, reason: 'used', fromContainerId: 'a2', toContainerId: null, note: '', byUserId: 'u1', byName: 'Mateo', at, source: null, itemId: null }) as unknown as Movement

const marksOf = (parts: PartLowMark[], error: string | null = null) => async () => ({ parts, error })

function draw(input: { lines: ContainerLine[]; movements?: Movement[]; readMarks: () => Promise<{ parts: PartLowMark[]; error: string | null }> }) {
  return renderWithProviders(<TallyRunningLow jobId="j1" containers={[box]} places={[]} lines={input.lines} movements={input.movements ?? []} now={NOW} onOpenBox={() => {}} byUserId="u1" onAsk={() => {}} tell={async () => true} readMarks={input.readMarks} />)
}

describe('TallyRunningLow with the office’s marks', () => {
  it('lists a part at the office’s mark with no Used press at all', async () => {
    draw({ lines: [line('p1', 'ZZ test valve', 8), line('p2', 'ZZ test union', 30)], readMarks: marksOf([{ id: 'p1', low_mark: 10 }, { id: 'p2', low_mark: 10 }]) })
    const section = await screen.findByTestId('site-running-low')
    const drawn = [...section.querySelectorAll('[data-running-low-row]')] as HTMLElement[]
    // The union holds 30, over its mark of 10, and is not listed.
    expect(drawn).toHaveLength(1)
    expect(drawn[0]!.textContent).toContain('ZZ test valve')
    expect(within(drawn[0]!).getByTestId('running-low-days-left').textContent).toBe('at the office’s mark of 10')
    expect(within(section).getByTestId('running-low-mark-rule')).toBeTruthy()
    // A helper cannot file a request, so the row ends in Tell the office.
    expect(within(drawn[0]!).getByRole('button', { name: 'Tell the office: ZZ test valve' })).toBeTruthy()
    expect(screen.queryByTestId('running-low-marks-not-read')).toBeNull()
  })

  it('draws no section when no part has a pace and the office marked none', async () => {
    const read = vi.fn(marksOf([]))
    draw({ lines: [line('p1', 'ZZ test valve', 8)], readMarks: read })
    await waitFor(() => expect(read).toHaveBeenCalled())
    expect(screen.queryByTestId('site-running-low')).toBeNull()
  })

  it('draws no section when the marked part is over its mark', async () => {
    const read = vi.fn(marksOf([{ id: 'p1', low_mark: 5 }]))
    draw({ lines: [line('p1', 'ZZ test valve', 8)], readMarks: read })
    await waitFor(() => expect(read).toHaveBeenCalled())
    expect(screen.queryByTestId('site-running-low')).toBeNull()
  })

  it('goes by the pace alone and says so when the marks could not be read', async () => {
    // 2 on hand at 3 a week is about 4 days: low by its pace.
    draw({ lines: [line(null, 'ZZ test elbow', 2), line('p1', 'ZZ test valve', 8)], movements: [usedRow('u1', 'ZZ test elbow', 3, ago(5)), usedRow('u2', 'ZZ test elbow', 3, ago(1))], readMarks: marksOf([], 'The low marks could not be read.') })
    const note = await screen.findByTestId('running-low-marks-not-read')
    expect(note.textContent).toBe(MARKS_NOT_READ)
    const drawn = [...screen.getByTestId('site-running-low').querySelectorAll('[data-running-low-row]')] as HTMLElement[]
    expect(drawn).toHaveLength(1)
    expect(within(drawn[0]!).getByTestId('running-low-days-left').textContent).toBe('about 4 days left')
  })
})
