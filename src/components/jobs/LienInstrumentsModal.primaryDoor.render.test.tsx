// @vitest-environment jsdom
/**
 * The job's Lien window read by a role the Lien desk does not let in (finding 1003 of run 26's walk): a primary who
 * is a job's account manager opens the window from the job's Documents. A step worked on the desk drew **Open it on
 * the Lien desk ›**, and the press closed the window and landed them on the Dashboard with no word. The band now says
 * the step is the office's and draws no door, whatever the window's host hands it. Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, waitFor } from '@testing-library/react'
import { makeInvoice, makeJob, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import LienInstrumentsModal from './LienInstrumentsModal'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'primary' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/fetchJobWithDetailsById', () => ({ fetchJobWithDetailsById: vi.fn(async () => null) }))
vi.mock('../../lib/jobs/lienJobPathIo', () => ({ readLienJobPath: vi.fn(() => new Promise(() => {})), setJobLienPathAnswer: vi.fn() }))
vi.mock('../../lib/jobs/lienNoticePayPageAssets', () => ({ buildPayPageAssets: async () => ({}) }))
vi.mock('../../lib/supabaseAccessTokenForEdge', () => ({ getAccessTokenForEdgeFunctions: async () => null }))

const INV = makeInvoice({ id: 'inv-4102', job_id: 'job-4102', amount: 1500, sequence_order: 1, status: 'billed', billed_at: '2026-08-18T14:28:00Z', sent_to_customer_at: '2026-08-18T14:28:10Z', estimated_bill_date: '2026-09-05', bill_to_party: null, bill_to_email: null })

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('LienInstrumentsModal · a role the Lien desk does not let in (finding 1003)', () => {
  it('a step worked on the desk says it is the office’s, and no press to the desk is drawn', async () => {
    // An original contractor's affidavit to draft is the desk's step. The day is pinned inside the fixture's window.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T15:00:00Z'))
    const job = makeJob({
      id: 'job-4102',
      hcp_number: '4102',
      job_name: 'Service Visit — 628 Tarrow Rd (HCP 4102)',
      job_address: '628 Tarrow Rd, San Antonio, TX 78209',
      status: 'billed',
      customer_id: 'cust-rilvo',
      customer_name: 'Rilvo Sorn Zelmar',
      customer_email: 'rilvo@example.test',
      gc_customer_id: null,
      gcCustomer: null,
      bill_to_party: 'customer',
      invoices: [INV],
      payments: [],
      created_at: new Date().toISOString(),
      last_work_date: null,
    })
    const onOpenLienDesk = vi.fn()
    renderWithProviders(
      <LienInstrumentsModal open onClose={() => {}} invoice={INV} signerNameFallback="Pat Lee, Master Plumber" authEmail="office@example.test" job={job} onOpenLienDesk={onOpenLienDesk} deskAffidavit={{ state: 'to_draft', missing: [], holdUntil: null }} />,
    )
    await settle()
    const band = await waitFor(() => {
      const el = document.querySelector('[data-lien-timeline-verdict]') as HTMLElement | null
      expect(el?.textContent).toMatch(/Draft the affidavit/)
      return el!
    })
    expect(band.querySelector('[data-lien-window-next-step-office]')?.textContent).toBe('The office does this step on the Lien desk.')
    // Finding 1038: the sentence may shrink, so it wraps inside the box on a phone.
    expect((band.querySelector('[data-lien-window-next-step-office]') as HTMLElement).style.flexShrink).toBe('1')
    expect(document.querySelector('[data-lien-window-next-step-button]')).toBeNull()
    // No other door of the window goes to the desk either.
    expect([...document.querySelectorAll('button')].filter((b) => /Lien desk/.test(b.textContent ?? ''))).toEqual([])
    expect(onOpenLienDesk).not.toHaveBeenCalled()
  })
})
