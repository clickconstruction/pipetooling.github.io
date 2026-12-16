// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useLienPacketDownload } from './useLienPacketDownload'
import type { LienDeskData } from '../../lib/jobs/lienDeskData'
import type { LienCandidate } from '../../lib/jobs/lienDaily'

const io = vi.hoisted(() => ({ items: vi.fn(), stamp: vi.fn(), file: vi.fn(), print: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { from: () => ({ select: () => ({ in: io.items }) }) } }))
vi.mock('../../lib/jobs/lienLeftOutIo', () => ({ readLienLeftOut: async () => [] }))
vi.mock('../../lib/jobs/lienDeskIo', () => ({ markLienDeskItemsPrinted: io.stamp }))
vi.mock('../../lib/sent/sentCopiesIo', () => ({ fileSentCopy: io.file }))
vi.mock('../../lib/jobsDocuments/printWindow', () => ({ openHtmlPrintWindow: io.print }))
vi.mock('./useLienRunEnclosures', () => ({ useLienRunEnclosures: () => ({ read: true, invoiceDocsByJob: {}, payByJob: {} }) }))

describe('download recheck', () => {
  it.each(['unchanged', 'price changed', 'approval withdrawn', 'incomplete'])('%s', async (scenario) => {
    const item = { job_id: 'j', id: 'i', updated_at: 'v1', status: 'approved', kind: 'affidavit' }
    const candidate = { item, key: 'affidavit:j', version: 'v1' } as LienCandidate
    const data = { jobsById: { j: { job_name: 'ZZ Test Cedar' } } } as unknown as LienDeskData
    const onChanged = vi.fn()
    const prepared = vi.fn(async () => ({ html: '<html>ZZ Test</html>', copies: [{ filing: { jobIds: ['j'], title: 'ZZ Test', kind: 'lien_affidavit' }, html: 'ZZ Test' }] }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    vi.stubGlobal('URL', class extends URL { static createObjectURL() { return 'blob:test' } })
    io.items.mockResolvedValue({ data: [{ ...item, status: scenario === 'approval withdrawn' ? 'held' : 'approved' }], error: null })
    try {
      const view = renderHook(({ refreshed }) => useLienPacketDownload({
        through: '2026-12-20', account: 'viewer', pending: false, data: refreshed ? { ...data } : data,
        missing: refreshed && scenario === 'incomplete' ? ['filings'] : [],
        plan: { tasks: [], reasons: new Map(), run: null, eligible: [{ ...candidate, version: refreshed && scenario === 'price changed' ? 'v2' : 'v1' }] },
        issuer: null, stripeMode: 'live', todayYmd: '2026-12-15', affidavitsRun: prepared, onChanged,
      }), { initialProps: { refreshed: false } })
      act(() => view.result.current.start())
      expect(onChanged).toHaveBeenCalledOnce()
      expect(click).not.toHaveBeenCalled()
      view.rerender({ refreshed: true })
      await waitFor(() => expect(view.result.current.busy).toBe(false))
      expect(click).toHaveBeenCalledTimes(scenario === 'unchanged' ? 1 : 0)
      expect(view.result.current.report.length).toBeGreaterThan(0)
      expect(io.stamp).not.toHaveBeenCalled()
      expect(io.file).not.toHaveBeenCalled()
      expect(io.print).not.toHaveBeenCalled()
      view.unmount()
    } finally { vi.unstubAllGlobals(); click.mockRestore() }
  })
})
