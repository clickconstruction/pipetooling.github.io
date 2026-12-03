// @vitest-environment jsdom
/**
 * Dispatch Mode's Schedule tab and the bids of a day (punch list #469, step 6): an office block on a kept day reads
 * *Bids · 2* with the office job on hover, its sheet carries that title, and **Open the job** shows the labels
 * first, with **Open the office job** behind them. Job Mode's own schedule reads none. Made-up people and bids.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { installDomShims, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import DispatchModeSchedule from './DispatchModeSchedule'

const openJobDetail = vi.fn()
const asked: boolean[] = []
const OFFICE = { id: 'b1', assigneeUserId: 'u-dana', assigneeName: 'Dana Whitlock', timeStart: '08:00:00', timeEnd: '16:00:00', note: null, sharedBlockGroupId: null, jobId: 'j-office', hcpNumber: '000', clickNumber: null, jobName: 'Office', jobAddress: '', customerName: '', serviceTypeName: null }
const FIELD = { ...OFFICE, id: 'b2', assigneeUserId: 'u-mal', assigneeName: 'Malachi', jobId: 'j473', hcpNumber: '473', jobName: 'Mike Holmby' }
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})
vi.mock('../../contexts/JobDetailModalContext', () => ({ useJobDetailModal: () => ({ openJobDetail }) }))
vi.mock('../../hooks/useJobAccountStrips', () => ({ useJobAccountStrips: () => ({ byJob: new Map(), loaded: true, reload: () => {} }) }))
vi.mock('./DispatchModeFooter', () => ({ DISPATCH_MODE_FOOTER_HEIGHT_PX: 56 }))
vi.mock('../../lib/dispatchModeSchedule', async () => {
  const actual = await vi.importActual<typeof import('../../lib/dispatchModeSchedule')>('../../lib/dispatchModeSchedule')
  return {
    ...actual,
    fetchDispatchModeDayJobCounts: async () => ({ data: new Map(), error: null }),
    fetchDispatchModeDayBlocks: async () => ({ data: [OFFICE, FIELD], error: null, errorKind: null }),
  }
})
vi.mock('../../hooks/useScheduleBidDays', () => ({
  useScheduleBidDays: (_from: string, _to: string, enabled: boolean) => {
    asked.push(enabled)
    return (b: { userId?: string | null; jobId?: string | null }) =>
      enabled && b.userId === 'u-dana' && b.jobId === 'j-office'
        ? {
            userId: 'u-dana',
            workDate: '2026-12-01',
            title: 'Bids · 2',
            labels: [
              { bidId: 'b-412', number: 'BP412', name: 'Ridgeway Clinic', kind: 'changed', did: 'priced', color: 'var(--text-link)' },
              { bidId: 'b-420', number: 'BP420', name: 'Mill Street', kind: 'added', did: 'added', color: '#0f766e' },
            ],
          }
        : null
  },
}))

beforeAll(installDomShims)
afterEach(() => { cleanup(); openJobDetail.mockClear(); asked.length = 0 })

describe('DispatchModeSchedule · the bids of a day', () => {
  it('an office block on a kept day reads Bids · 2, and a block in the field reads as its job', async () => {
    renderWithProviders(<DispatchModeSchedule />)
    await settle()
    const office = document.querySelector('[data-dispatch-mode-block="b1"]') as HTMLElement
    expect(office.textContent).toContain('Bids · 2')
    expect(office.textContent).not.toContain('000 · Office')
    expect(within(office).getByTitle('000 · Office')).toBeTruthy()
    expect((document.querySelector('[data-dispatch-mode-block="b2"]') as HTMLElement).textContent).toContain('473 · Mike Holmby')
  })

  it('the sheet carries the title, Open the job shows the labels, and the office job opens from there', async () => {
    renderWithProviders(<DispatchModeSchedule />)
    await settle()
    fireEvent.click(document.querySelector('[data-dispatch-mode-block="b1"]') as HTMLElement)
    const sheet = screen.getByRole('dialog', { name: /Bids · 2/ })
    fireEvent.click(within(sheet).getByText('Open the job'))
    await settle()
    expect(openJobDetail).not.toHaveBeenCalled()
    const win = screen.getByRole('dialog', { name: /Bids · 2 · Dana Whitlock/ })
    expect(within(win).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['BP412 Ridgeway Clinic · priced', 'BP420 Mill Street · added'])
    fireEvent.click(within(win).getByRole('button', { name: 'Open the office job' }))
    expect(openJobDetail).toHaveBeenCalledWith({ jobId: 'j-office' })
  })

  it('Job Mode’s own schedule asks for none', async () => {
    renderWithProviders(<DispatchModeSchedule selfUserId="u-dana" />)
    await settle()
    expect(asked.every((e) => e === false)).toBe(true)
    expect(document.body.textContent).not.toContain('Bids · 2')
  })
})
