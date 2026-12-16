// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import BoxNamePreview from './BoxNamePreview'
import { previewBoxNames, type PreviewBox } from '../../lib/materials/boxNamePreview'
import { ON_SITE_REFRESH_AFTER_MS } from '../../lib/materials/onSiteFresh'

const state = vi.hoisted(() => ({ version: 1, read: vi.fn() }))
vi.mock('../../hooks/useOnSiteStore', () => ({ useOnSiteStoreVersion: () => state.version }))
vi.mock('../../lib/materials/boxNamePreviewIo', () => ({ readBoxNamePreview: state.read }))
vi.mock('../../lib/materials/onSiteJobWords', () => ({ onSiteJobWords: (job: { id: string }) => job.id === 'second' ? 'South Court' : 'North Court' }))

const current: PreviewBox[] = [
  { id: 'a', jobId: 'j', label: 'G6 GAS VALVES', kind: 'cage', said: 'Brass valves', createdAt: '2026-11-01', retiredAt: null },
  { id: 'b', jobId: 'j', label: 'G7 PILE OF FITTINGS', kind: 'cage', createdAt: '2026-11-01', retiredAt: null },
  { id: 'c', jobId: 'j', label: 'T8678', kind: 'box', createdAt: '2026-11-01', retiredAt: null },
]
const plan = { jobs: [{ id: 'j' }], rows: previewBoxNames(current, []) }
const panel = (role: string | null = 'dev', jobId = 'j', userId: string | null = 'me') =>
  <BoxNamePreview jobId={jobId} userId={userId} role={role} current={current} knownSites={new Map()} />
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Preview tidy box names' }))

afterEach(() => { cleanup(); vi.useRealTimers(); state.read.mockReset() })

describe('Tidy preview', () => {
  it('shows both jobs’ duplicate names instead of an all-clear', async () => {
    const boxes = [{ ...current[0]!, label: 'G6' }, { ...current[1]!, label: 'G6', jobId: 'second' }]
    state.read.mockResolvedValue({ jobs: [{ id: 'j' }, { id: 'second' }], rows: previewBoxNames(boxes, []) })
    render(panel())
    open()
    expect((await screen.findByText(/2 jobs checked/)).textContent).toContain('2 jobs checked · 0 suggested · 2 held')
    expect(screen.queryByText(/All active box names follow the rule/)).toBeNull()
    expect(screen.getAllByText('Needs review')).toHaveLength(2)
    expect(screen.getAllByText('G6')).toHaveLength(2)
    expect(screen.getByText('North Court')).toBeTruthy()
    expect(screen.getByText('South Court')).toBeTruthy()
    expect(screen.getByText('Brass valves')).toBeTruthy()
  })

  it.each(['dev', 'master_technician', 'assistant', 'controller'])('opens only on request for %s and never offers a write', async role => {
    state.read.mockResolvedValue(plan)
    render(panel(role))
    expect(state.read).not.toHaveBeenCalled()
    open()
    await screen.findByText('G6')
    expect(screen.getByText('Brass valves')).toBeTruthy()
    expect(screen.getByText('Fittings')).toBeTruthy()
    expect(screen.getByText(/Loose pile/)).toBeTruthy()
    expect(screen.getByText(/between 1 and 999/)).toBeTruthy()
    expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual(['Close preview', 'Read site again'])
  })
  it.each(['helpers', 'subcontractor', 'primary', 'superintendent', 'estimator', null])('has no preview for %s or a missing identity', role => {
    const view = render(panel(role))
    expect(screen.queryByRole('button')).toBeNull()
    view.rerender(panel('dev', 'j', null))
    expect(screen.queryByRole('button')).toBeNull()
    expect(state.read).not.toHaveBeenCalled()
  })
  it('clears old suggestions before a failed refresh and recovers only on a new read', async () => {
    state.read.mockResolvedValueOnce(plan).mockRejectedValueOnce(new Error('Incomplete site')).mockResolvedValueOnce(plan)
    render(panel())
    open()
    await screen.findByText('G6')
    fireEvent.click(screen.getByText('Read site again'))
    expect(screen.queryByText('G6')).toBeNull()
    expect((await screen.findByRole('alert')).textContent).toContain('Incomplete site')
    fireEvent.click(screen.getByText('Read site again'))
    await screen.findByText('G6')
    fireEvent(window, new Event('offline'))
    expect(screen.queryByText('G6')).toBeNull()
  })
  it('discards late responses on job change and hides results when local material changes', async () => {
    let finish!: (value: typeof plan) => void
    state.read.mockReturnValueOnce(new Promise(resolve => { finish = resolve })).mockResolvedValueOnce(plan)
    const view = render(panel())
    open()
    view.rerender(panel('dev', 'new-job'))
    await act(async () => finish(plan))
    expect(screen.queryByText('G6')).toBeNull()
    view.rerender(panel())
    open()
    await screen.findByText('G6')
    state.version++
    view.rerender(panel())
    expect(screen.queryByText('G6')).toBeNull()
  })
  it('expires a snapshot even while the page stays open', async () => {
    vi.useFakeTimers()
    state.read.mockResolvedValue(plan)
    render(panel())
    await act(async () => { open() })
    expect(screen.getByText('G6')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(ON_SITE_REFRESH_AFTER_MS) })
    expect(screen.queryByText('G6')).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain('out of date')
  })
})
