// @vitest-environment jsdom
/**
 * The job's Lien window on a ZZ test job, read by the office (finding 1002 of run 26's walk, the band's half). The
 * Lien desk leaves test jobs out for everyone but a dev who switched them on. A step worked on the desk drew **Open it
 * on the Lien desk ›**, and the press closed the window and landed on a desk that does not hold the job. The band now
 * says why it has no press. A job that is not a test job keeps its press. Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, waitFor } from '@testing-library/react'
import { makeInvoice, makeJob, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import LienInstrumentsModal from './LienInstrumentsModal'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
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

const jobOf = (over: Record<string, unknown>) =>
  makeJob({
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
    ...over,
  })

async function band(job: ReturnType<typeof makeJob>, onOpenLienDesk: () => void): Promise<HTMLElement> {
  renderWithProviders(
    <LienInstrumentsModal open onClose={() => {}} invoice={INV} signerNameFallback="Pat Lee, Master Plumber" authEmail="office@example.test" job={job} onOpenLienDesk={onOpenLienDesk} deskAffidavit={{ state: 'to_draft', missing: [], holdUntil: null }} />,
  )
  await settle()
  return waitFor(() => {
    const el = document.querySelector('[data-lien-timeline-verdict]') as HTMLElement | null
    expect(el?.textContent).toMatch(/Draft the affidavit/)
    return el!
  })
}

describe('LienInstrumentsModal · a ZZ test job the Lien desk leaves out (finding 1002, the band)', () => {
  it('a step worked on the desk says the desk leaves test jobs out, and no press to the desk is drawn', async () => {
    // An original contractor's affidavit to draft is the desk's step. The day is pinned inside the fixture's window.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T15:00:00Z'))
    const onOpenLienDesk = vi.fn()
    const el = await band(jobOf({ job_name: 'ZZ Test Tarrow Rd (HCP 4102)', customer_name: 'ZZ Test Rilvo' }), onOpenLienDesk)
    expect(el.querySelector('[data-lien-window-next-step-test-job]')?.textContent).toBe('This step is worked on the Lien desk. The desk leaves test jobs out.')
    // Finding 1038: the sentence may shrink, so it wraps inside the box on a phone.
    expect((el.querySelector('[data-lien-window-next-step-test-job]') as HTMLElement).style.flexShrink).toBe('1')
    expect(document.querySelector('[data-lien-window-next-step-button]')).toBeNull()
    expect([...document.querySelectorAll('button')].filter((b) => /Lien desk/.test(b.textContent ?? ''))).toEqual([])
    expect(onOpenLienDesk).not.toHaveBeenCalled()
  })

  it('a job that is not a test job keeps its press to the desk', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T15:00:00Z'))
    const el = await band(jobOf({}), vi.fn())
    expect(el.querySelector('[data-lien-window-next-step-test-job]')).toBeNull()
    expect(document.querySelector('[data-lien-window-next-step-button]')?.textContent).toMatch(/Lien desk/)
  })
})
