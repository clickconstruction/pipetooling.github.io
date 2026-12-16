// @vitest-environment jsdom
/**
 * Render smokes for the Lien instruments modal's demand-letter tab (v2.3425):
 * the debtor block reads the bill's party, the statement of account lists the
 * bill as sent, and the preview's Re line carries the bill's number. Wiring
 * only — the statement math lives in src/lib/jobsDocuments/demandLetter.test.ts.
 */
import { describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { makeInvoice, makeJob, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import LienInstrumentsModal from './LienInstrumentsModal'
import { fetchJobWithDetailsById } from '../../lib/fetchJobWithDetailsById'
// The § Rules window is a lazy chunk that carries every help guide (v2.4695). Its first import takes about a
// second alone and outlasts a case's 5 s under a loaded full run (the flake on 2026-10-08), so the file loads it
// here, outside every case's clock; the door's React.lazy then resolves from the module cache (v2.4955).
import './LienRulesModal'
import { moneyText } from '../../test/moneyText'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/fetchJobWithDetailsById', () => ({ fetchJobWithDetailsById: vi.fn(async () => null) }))
// The lien path window's reads (v2.7526): never answered here, so the window opens on *Reading the job…*.
vi.mock('../../lib/jobs/lienJobPathIo', () => ({ readLienJobPath: vi.fn(() => new Promise(() => {})), setJobLienPathAnswer: vi.fn() }))
// The pay codes (v2.4849) are drawn by a canvas the test runner has not got; the rows stand without them.
vi.mock('../../lib/jobs/lienNoticePayPageAssets', () => ({ buildPayPageAssets: async () => ({}) }))
vi.mock('../../lib/supabaseAccessTokenForEdge', () => ({ getAccessTokenForEdgeFunctions: async () => null }))

const INV = makeInvoice({
  id: 'inv-4102',
  job_id: 'job-4102',
  amount: 1500,
  sequence_order: 1,
  status: 'billed',
  billed_at: '2026-08-18T14:28:00Z',
  sent_to_customer_at: '2026-08-18T14:28:10Z',
  estimated_bill_date: '2026-09-05',
  stripe_invoice_memo: 'Service Visit (HCP #4102) Added gas line and a second line under the porch.',
  bill_to_party: null,
  bill_to_email: null,
})

function job(over: Record<string, unknown> = {}) {
  return makeJob({
    id: 'job-4102',
    hcp_number: '4102',
    job_name: 'Service Visit — 628 Tarrow Rd (HCP 4102)',
    job_address: '628 Tarrow Rd, San Antonio, TX 78209',
    status: 'billed',
    customer_id: 'cust-rilvo',
    customer_name: 'Rilvo Sorn Zelmar & Kestmere Quillan Fenna',
    customer_email: 'rilvo@example.test',
    gc_customer_id: 'cust-rlc',
    gcCustomer: { id: 'cust-rlc', name: 'RLC- Dunmere Mallin' },
    bill_to_party: 'gc',
    invoices: [INV],
    payments: [],
    ...over,
  })
}

const baseProps = {
  open: true,
  onClose: () => {},
  invoice: INV,
  signerNameFallback: 'Malachi Whites, Master Plumber',
  authEmail: 'office@clickplumbing.test',
}

describe('LienInstrumentsModal · demand letter reads the bill', () => {
  it('the header carries the job’s timeline (v2.3781) instead of two dates', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy())
    const strip = document.querySelector('[data-lien-window-timeline]') as HTMLElement
    expect(strip.textContent).toContain('§ 53.052')
    expect(strip.textContent).toContain('Next on the path')
    expect(screen.queryByText(/File by /)).toBeNull()
  })

  it('a job an open in-kind deal pays opens whole and says it is off the Lien desk; any other job says nothing (v2.7253)', async () => {
    const { unmount } = renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ in_kind_arrangement_id: 'deal-1' })} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy())
    const note = document.querySelector('[data-lien-window-in-kind]') as HTMLElement
    expect(note.textContent).toContain('Paid in kind')
    expect(note.textContent).toContain('off the Lien desk while the deal is open')
    // The window is whole under the note: the steps, § Rules and the demand letter's foot are all there.
    expect(screen.getByTestId('lien-rules-door')).toBeTruthy()
    expect(document.querySelector('[data-demand-foot]')).toBeTruthy()
    unmount()
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy())
    expect(document.querySelector('[data-lien-window-in-kind]')).toBeNull()
  })

  it('a job a person took off the lien path opens whole, says so with the reason, and offers the office the way back; any other job offers Not lienable… (v2.7521, v2.7526)', async () => {
    const { unmount } = renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ lien_path_answer: 'off_path', lien_path_reason: 'The bill is for trips to pick up checks.', lien_path_answered_at: '2026-09-10T15:00:00Z' })} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy())
    const note = document.querySelector('[data-lien-window-off-path]') as HTMLElement
    expect(note.textContent).toContain('Off the lien path')
    expect(note.textContent).toContain('Someone took this job off the lien path on Sep 10. The reason given: The bill is for trips to pick up checks.')
    expect(document.querySelector('[data-lien-window-not-lienable]')).toBeNull()
    // The window is whole under the note.
    expect(screen.getByTestId('lien-rules-door')).toBeTruthy()
    fireEvent.click(document.querySelector('[data-lien-window-put-back]')!)
    expect(await screen.findByTestId('lien-job-path-window')).toBeTruthy()
    unmount()
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy())
    expect(document.querySelector('[data-lien-window-off-path]')).toBeNull()
    const door = document.querySelector('[data-lien-window-not-lienable]') as HTMLElement
    expect(door.textContent).toContain('Not lienable…')
    fireEvent.click(door.querySelector('button')!)
    expect(await screen.findByTestId('lien-job-path-window')).toBeTruthy()
  })

  it('a computer keeps the steps as a row and its doors, has a × that closes (v2.4398), and has no lientooling.com door (v2.4403)', async () => {
    const onClose = vi.fn()
    renderWithProviders(<LienInstrumentsModal {...baseProps} onClose={onClose} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy())
    expect(document.querySelector('[data-lien-window-fold]')).toBeNull()
    expect(document.querySelector('[data-lien-window-papers]')).toBeNull()
    expect(screen.getByTestId('lien-rules-door')).toBeTruthy()
    expect(screen.queryByText(/lientooling/)).toBeNull()
    // a computer's foot keeps Cancel and its one wrapping row, and the email panel opens above it (v2.4409 changes a phone only)
    const foot = document.querySelector('[data-demand-foot]') as HTMLElement
    expect(foot.style.display).toBe('flex')
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Email with the PDF…' }))
    expect(document.querySelector('[data-demand-email]')).toBeTruthy()
    expect(document.querySelector('[data-demand-foot]')).toBeTruthy()
    // and Save & record send… stays a panel at the foot, never the phone's sheet (v2.4414)
    fireEvent.click(screen.getByRole('button', { name: 'Save & record send…' }))
    expect(document.querySelector('[data-demand-record-panel]')).toBeTruthy()
    expect(document.querySelector('[data-lien-record-sheet="demand"]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('a computer’s paper tabs say which paper is lit, and the press moves it (finding 833, v2.9242)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-papers-row]')).toBeTruthy())
    const row = document.querySelector<HTMLElement>('[data-lien-window-papers-row]')!
    expect(row.getAttribute('role')).toBe('tablist')
    const tabs = [...row.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
    expect(tabs.length).toBeGreaterThanOrEqual(3)
    expect(tabs.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent)).toEqual(['Demand letter'])
    fireEvent.click(tabs[2]!)
    expect([...row.querySelectorAll('[role="tab"]')].map((t) => t.getAttribute('aria-selected'))).toEqual(tabs.map((_, i) => String(i === 2)))
  })

  it('Retainage is the third paper tab, and it opens the tab that reads the notice (punch list #486, v2.9276)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-papers-row]')).toBeTruthy())
    const row = document.querySelector<HTMLElement>('[data-lien-window-papers-row]')!
    const tabs = [...row.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
    expect(tabs.slice(0, 4).map((t) => t.textContent)).toEqual(['Demand letter', '§ 53.056 notice', 'Retainage', 'Lien affidavit'])
    fireEvent.click(tabs[2]!)
    // The job keeps no day our contract ended, so the tab says so. It is on every job.
    expect(document.querySelector('[data-lien-retainage-tab]')?.getAttribute('data-lien-retainage-tab')).toBe('none')
    expect(document.querySelector('[data-lien-retainage-standing]')?.textContent).toBe('No retainage is recorded on this job.')
  })

  it('reads the day our contract ended from its own read of the job, when the opener’s row is a save behind (finding 874)', async () => {
    // Edit Job has just kept the day and the retainage. The row the Pipeline holds has neither yet.
    vi.mocked(fetchJobWithDetailsById).mockResolvedValueOnce(job({ lien_contract_ended_on: '2099-01-05', lien_retainage_held: 1250 } as never))
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} initialTab="retainage" />)
    await waitFor(() => expect(document.querySelector('[data-lien-retainage-tab]')?.getAttribute('data-lien-retainage-tab')).toBe('to_send'))
    expect(document.querySelector('[data-lien-retainage-line="ended"]')?.textContent).toBe('Jan 5, 2099')
    expect(document.querySelector('[data-lien-retainage-line="deadline"]')?.textContent).toBe('Feb 4, 2099')
    expect(document.querySelector('[data-lien-retainage-line="held"]')?.textContent?.replace(/\s/g, '')).toBe('$1,250.00')
  })

  it('reads who the job contracted with from its own read of the job, when the opener’s row is a save behind (finding 892)', async () => {
    const noGc = { gc_customer_id: null, gcCustomer: null, bill_to_party: 'customer' }
    // A job with no GC over it owes no monthly notice, and the tab says so.
    const first = renderWithProviders(<LienInstrumentsModal {...baseProps} job={job(noGc)} initialTab="notice" />)
    await waitFor(() => expect(document.body.textContent).toContain('No monthly notice required'))
    first.unmount()
    // Edit Job has just kept a GC. The row the Pipeline holds still names none, and the window's own read names one.
    vi.mocked(fetchJobWithDetailsById).mockResolvedValueOnce(job())
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job(noGc)} initialTab="notice" />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-paper-columns]')).not.toBeNull())
    await waitFor(() => expect(document.body.textContent).not.toContain('No monthly notice required'))
  })

  describe('the Retainage tab’s doors land where their words say (finding 873)', () => {
    // The database's answer for one job, by the read's name. Any other read answers as the stub does.
    const answerStanding = async (rows: Array<{ job_id: string; on_desk: boolean; why_off: string | null }>) => {
      // The client's own type for `rpc` is too deep for a spy's signature, so the stub is read through a plain shape.
      const sb = (await import('../../lib/supabase')).supabase as unknown as { rpc: (name: string, args?: unknown) => unknown }
      const asked: unknown[] = []
      const plain = sb.rpc.bind(sb)
      const spy = vi.spyOn(sb, 'rpc').mockImplementation((name: string, args?: unknown) => {
        if (name !== 'lien_retainage_standing') return plain(name, args)
        asked.push(args)
        return Promise.resolve({ data: rows, error: null })
      })
      return { asked, restore: () => spy.mockRestore() }
    }
    const doors = () => [...document.querySelectorAll<HTMLElement>('[data-lien-retainage-door]')].map((d) => d.textContent)
    const ENDED = { lien_contract_ended_on: '2099-01-05', lien_retainage_held: 1250 } as never

    const mailed = (jobId: string, projectDescription: string) => ({
      id: 'ret-' + jobId, job_id: jobId, kind: 'retainage_53_057', filed_at: '2026-12-02', created_at: '2026-12-02T19:00:00Z',
      voided_at: null, by_hand: true, amount: 1250, months_covered: [], sends: [],
      fields: { noticeDate: '2026-12-02', projectDescription, claimantName: 'ZZ Test Elm',
        laborMaterialsType: 'Plumbing', originalContractorName: 'ZZ Test Brook', contractedWithIfDifferent: '',
        claimAmount: '1250.00', contactPerson: 'Test Office', claimantAddress: '12 Example St' },
    })
    const stubFilings = async (read: (jobId: string) => Promise<unknown>) => {
      const sb = (await import('../../lib/supabase')).supabase as unknown as { from: (table: string) => unknown }
      const from = sb.from.bind(sb)
      return vi.spyOn(sb, 'from').mockImplementation(table => table === 'job_lien_filings'
        ? { select: () => ({ eq: (_key: string, id: string) => ({ order: () => read(id) }) }) }
        : from(table))
    }

    it.each([true, false])('opens only the recorded retainage page, closes and reopens one viewer (phone %s)', async phone => {
      const before = window.matchMedia
      const spy = await stubFilings(async id => ({ data: [mailed(id, 'ZZ Test Pine Annex')], error: null }))
      if (phone) window.matchMedia = ((query: string) => ({ matches: query.includes('max-width: 640px'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
      try {
        const onClose = vi.fn()
        renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ lien_contract_ended_on: '2026-11-13', lien_retainage_held: 1250 })} initialTab="retainage" onClose={onClose} />)
        const door = await screen.findByRole('button', { name: /See the page as it was mailed/ })
        expect(screen.queryByTestId('lien-stop-paper')).toBeNull()
        for (const close of ['button', 'escape']) {
          door.focus()
          fireEvent.click(door)
          const viewer = screen.getByTestId('lien-stop-paper')
          expect(document.activeElement === within(viewer).getByRole('button', { name: 'Close' })).toBe(true)
          expect(within(viewer).getByTestId('lien-stop-paper-page').textContent).toContain('ZZ Test Pine Annex')
          if (close === 'button') fireEvent.click(within(viewer).getByRole('button', { name: 'Close' }))
          else fireEvent.keyDown(window, { key: 'Escape' })
          expect(screen.queryByTestId('lien-stop-paper')).toBeNull()
          expect.soft(document.activeElement === door, 'restore focus after ' + close).toBe(true)
          expect(onClose).not.toHaveBeenCalled()
        }
      } finally {
        spy.mockRestore()
        window.matchMedia = before
      }
    })

    // Keep one modal mounted, as on the Lien desk. Resolve the requests in the order chosen by each test.
    const pendingFilings = async () => {
      const reads: Array<{ id: string; resolve: (result: unknown) => void }> = []
      const spy = await stubFilings(id => new Promise(resolve => reads.push({ id, resolve })))
      const modal = (id: string | null, refresh = false) => (
        <LienInstrumentsModal {...baseProps} invoice={refresh ? INV : null} open={!!id} initialTab="retainage"
          job={id ? job({ id, hcp_number: id.slice(4), lien_contract_ended_on: '2026-11-13', lien_retainage_held: 1250 }) : null} />
      )
      const { rerender } = renderWithProviders(modal('job-4102'))
      const answer = async (index: number, name: string | null, jobId?: string) => {
        const read = reads[index]!
        read.resolve(name ? { data: [mailed(jobId ?? read.id, name)], error: null } : { data: null, error: new Error('Read failed') })
        await settle()
      }
      const change = async (id: string | null, refresh = false) => {
        rerender(modal(id, refresh))
        await settle()
      }
      const expectClosed = (failed = false) => {
        expect(document.querySelector('[data-lien-window-timeline]')).toBeNull()
        expect(document.body.textContent).not.toContain('The retainage notice is still to send.')
        expect(screen.getByText(failed ? /Close the Lien window and reopen it/ : /Reading this job’s lien records/)).toBeTruthy()
        expect(document.querySelector('[data-lien-retainage-tab]')).toBeNull()
        expect(document.querySelector('[data-lien-retainage-door="page"]')).toBeNull()
        expect(screen.queryByTestId('lien-stop-paper')).toBeNull()
      }
      const show = (name: string) => {
        fireEvent.click(screen.getByRole('button', { name: /See the page as it was mailed/ }))
        expect(screen.getByTestId('lien-stop-paper-page').textContent).toContain(name)
      }
      return { answer, change, expectClosed, show, restore: () => spy.mockRestore() }
    }

    it('drops an open page on a direct job change and fails closed until a matching retry succeeds', async () => {
      const t = await pendingFilings()
      try {
        await t.answer(0, 'First copy')
        t.show('First copy')
        await t.change('job-8204')
        t.expectClosed()
        await t.answer(1, null)
        t.expectClosed(true)
        await t.change(null)
        await t.change('job-8204')
        await t.answer(2, 'Wrong job', 'job-4102')
        t.expectClosed(true)
        await t.change('job-8204', true)
        await t.answer(3, 'Second copy')
        t.show('Second copy')
      } finally { t.restore() }
    })

    it.each(['current bill', 'earlier bill with monthly notice'])('the header waits for the same retainage record as the tab (%s)', async scenario => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-15T18:00:00Z'))
      const earlier = scenario.startsWith('earlier')
      const day = earlier ? '2026-11-18' : '2026-12-01'
      const bill = { ...INV, billed_at: day + 'T12:00:00Z', sent_to_customer_at: day + 'T13:00:00Z' }
      const record = mailed(INV.job_id, 'Confirmed copy')
      const monthly = earlier ? [{ ...record, id: 'monthly', kind: 'notice_53_056', months_covered: ['2026-11'] }] : []
      let answer: (result: unknown) => void
      const spy = await stubFilings(() => new Promise(resolve => { answer = resolve }))
      try {
        const props = { ...baseProps, job: job({ invoices: [bill], lien_contract_ended_on: '2026-11-20', lien_retainage_held: 1250 }), initialTab: 'retainage' as const }
        const modal = (invoice: typeof INV | null) => <LienInstrumentsModal {...props} invoice={invoice} />
        const { rerender } = renderWithProviders(modal(null))
        const header = () => document.querySelector('[data-lien-window-timeline]')?.textContent ?? ''
        const send = 'Send the § 53.057 retainage notice'
        await settle()
        expect(header()).not.toContain(send)
        answer!({ data: null, error: new Error('Read failed') })
        await settle()
        expect(header()).not.toContain(send)
        fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
        rerender(modal(bill))
        await settle()
        answer!({ data: [...monthly, { ...record, voided_at: '2026-12-05T18:00:00Z' }], error: null })
        await settle()
        expect(header()).toContain(send)
        rerender(modal(null))
        await settle()
        answer!({ data: [...monthly, record], error: null })
        await settle()
        expect(document.querySelector('[data-lien-retainage-tab="mailed"]')).toBeTruthy()
        expect(header()).toContain('§ 53.057')
        expect(header()).not.toContain(send)
        rerender(modal(bill))
        await settle()
        answer!({ data: null, error: new Error('Refresh failed') })
        await settle()
        expect(document.querySelector('[data-lien-retainage-tab="mailed"]')).toBeTruthy()
        expect(header()).not.toContain(send)
      } finally {
        spy.mockRestore()
        vi.useRealTimers()
      }
    })

    it.each(['empty', 'voided'])('shows the ordinary unsent status after a confirmed %s result', async kind => {
      const spy = await stubFilings(async id => ({
        data: kind === 'empty' ? [] : [{ ...mailed(id, 'Void copy'), voided_at: '2026-12-03T19:00:00Z' }], error: null,
      }))
      try {
        renderWithProviders(<LienInstrumentsModal {...baseProps} job={job(ENDED)} initialTab="retainage" />)
        expect(await screen.findByText('The retainage notice is still to send.')).toBeTruthy()
        expect(document.querySelector('[data-lien-retainage-door="page"]')).toBeNull()
      } finally { spy.mockRestore() }
    })

    it('ignores delayed copies and warnings after A → B → A, even when the job ID matches again', async () => {
      const t = await pendingFilings()
      try {
        await t.change(null)
        await t.change('job-8204')
        await t.change('job-4102')
        t.expectClosed()
        await t.answer(2, 'Current copy')
        t.show('Current copy')
        await t.answer(1, null)
        await t.answer(0, 'Outdated copy')
        expect(screen.getByTestId('lien-stop-paper-page').textContent).toContain('Current copy')
        expect(screen.queryByText(/lien records could not be read again/)).toBeNull()
      } finally { t.restore() }
    })

    it('keeps the latest same-job records on failure and ignores superseded refreshes', async () => {
      const t = await pendingFilings()
      try {
        await t.change('job-4102', true)
        await t.answer(1, 'Confirmed copy')
        await t.answer(0, 'Outdated copy')
        await t.change('job-4102')
        await t.answer(2, null)
        expect(screen.getByText(/lien records could not be read again/)).toBeTruthy()
        t.show('Confirmed copy')
      } finally { t.restore() }
    })

    it('opened from the Pipeline, the desk door is drawn once the database says the desk lists the job, and it goes to the desk', async () => {
      const { asked, restore } = await answerStanding([{ job_id: 'job-4102', on_desk: true, why_off: null }])
      const onOpenLienDesk = vi.fn()
      const onOpenEditJob = vi.fn()
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={job(ENDED)} initialTab="retainage" onOpenLienDesk={onOpenLienDesk} onOpenEditJob={onOpenEditJob} />)
      await waitFor(() => expect(doors()).toEqual(['Open it on the Lien desk ›']))
      // One job, read as far ahead as the desk reads its own list.
      expect(asked).toEqual([{ p_job_id: 'job-4102', p_within_days: 180 }])
      fireEvent.click(document.querySelector('[data-lien-retainage-door="desk"]')!)
      expect(onOpenLienDesk).toHaveBeenCalledWith('job-4102', 'retainage')
      expect(onOpenEditJob).not.toHaveBeenCalled()
      restore()
    })

    it('a ZZ test job the desk leaves out for this viewer gets no desk door, though the database says the desk lists it (finding 1002)', async () => {
      const { asked, restore } = await answerStanding([{ job_id: 'job-4102', on_desk: true, why_off: null }])
      const onOpenLienDesk = vi.fn()
      // An assistant never sees ZZ test jobs on the desk, so the desk would send them straight back to this window.
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ ...(ENDED as object), job_name: 'ZZ TEST walker retainage' })} initialTab="retainage" onOpenLienDesk={onOpenLienDesk} onOpenEditJob={vi.fn()} />)
      // No desk door of the window is live on such a job (v2.9466), so the database is not even asked where it stands.
      await settle()
      await waitFor(() => expect(document.querySelector('[data-lien-retainage-tab]')).not.toBeNull())
      expect(asked).toHaveLength(0)
      expect(document.querySelector('[data-lien-retainage-door="desk"]')).toBeNull()
      expect(onOpenLienDesk).not.toHaveBeenCalled()
      restore()
    })

    it('a job the desk does not list gets no desk door: with no retainage held the office sets it in Edit Job', async () => {
      const { restore } = await answerStanding([{ job_id: 'job-4102', on_desk: false, why_off: 'no_retainage' }])
      const onOpenLienDesk = vi.fn()
      const onOpenEditJob = vi.fn()
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ lien_contract_ended_on: '2099-01-05', lien_retainage_held: 0 } as never)} initialTab="retainage" onOpenLienDesk={onOpenLienDesk} onOpenEditJob={onOpenEditJob} />)
      await waitFor(() => expect(document.querySelector('[data-lien-retainage-tab]')?.getAttribute('data-lien-retainage-tab')).toBe('to_send'))
      await settle()
      expect(doors()).toEqual(['Set the retainage held ›'])
      fireEvent.click(document.querySelector('[data-lien-retainage-door="held"]')!)
      expect(onOpenEditJob).toHaveBeenCalledWith('job-4102', 'lien-contract')
      expect(onOpenLienDesk).not.toHaveBeenCalled()
      restore()
    })

    it('no answer from the database means no desk door, on a job that would have had one', async () => {
      const { restore } = await answerStanding([])
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={job(ENDED)} initialTab="retainage" onOpenLienDesk={vi.fn()} onOpenEditJob={vi.fn()} />)
      await waitFor(() => expect(document.querySelector('[data-lien-retainage-tab]')?.getAttribute('data-lien-retainage-tab')).toBe('to_send'))
      await settle()
      expect(doors()).toEqual([])
      restore()
    })

    it('no day on a job with a GC: the day’s door opens Edit Job on our contract, never the desk', async () => {
      const onOpenLienDesk = vi.fn()
      const onOpenEditJob = vi.fn()
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} initialTab="retainage" onOpenLienDesk={onOpenLienDesk} onOpenEditJob={onOpenEditJob} />)
      await waitFor(() => expect(doors()).toEqual(['Set the day our contract ended ›']))
      fireEvent.click(document.querySelector('[data-lien-retainage-door="contract_end"]')!)
      expect(onOpenEditJob).toHaveBeenCalledWith('job-4102', 'lien-contract')
      expect(onOpenLienDesk).not.toHaveBeenCalled()
    })

    it('no GC over the job: the words say why, and the door opens Edit Job on the general contractor', async () => {
      const onOpenEditJob = vi.fn()
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ gc_customer_id: null, gcCustomer: null, bill_to_party: 'customer' })} initialTab="retainage" onOpenLienDesk={vi.fn()} onOpenEditJob={onOpenEditJob} />)
      await waitFor(() => expect(doors()).toEqual(['Add the general contractor ›']))
      expect(document.querySelector('[data-lien-retainage-next]')?.textContent).toBe('A retainage notice goes to the owner and the general contractor. This job has no general contractor over it.')
      fireEvent.click(document.querySelector('[data-lien-retainage-door="gc"]')!)
      expect(onOpenEditJob).toHaveBeenCalledWith('job-4102', 'gc')
    })

    it('opened from the desk’s own row, the window knows the desk lists the job and does not ask', async () => {
      const { asked, restore } = await answerStanding([])
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={job(ENDED)} initialTab="retainage" deskRetainagePile="awaiting" onOpenLienDesk={vi.fn()} onOpenEditJob={vi.fn()} />)
      await waitFor(() => expect(doors()).toEqual(['Open it on the Lien desk ›']))
      await settle()
      expect(asked).toEqual([])
      restore()
    })
  })

  it('opened on the Retainage tab with the desk’s word, a job whose contract ended reads where its notice stands', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ lien_contract_ended_on: '2099-01-05' } as never)} initialTab="retainage" deskRetainagePile="awaiting" />)
    await waitFor(() => expect(document.querySelector('[data-lien-retainage-tab]')).toBeTruthy())
    expect(document.querySelector('[data-lien-retainage-tab]')?.getAttribute('data-lien-retainage-tab')).toBe('to_send')
    expect(document.querySelector('[data-lien-retainage-standing]')?.textContent).toBe('The retainage notice is drafted. It waits for approval.')
    expect(document.querySelector('[data-lien-retainage-line="ended"]')?.textContent).toBe('Jan 5, 2099')
  })

  it('§ Rules names this job with its notice and lien dates from its last work day (v2.4829)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ last_work_date: '2026-07-20' })} />)
    // Settle on the timeline the window's load paints, as the cases above do, before pressing the door.
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy())
    fireEvent.click(screen.getByTestId('lien-rules-door'))
    // The window arrives on the lazy chunk's Suspense retry.
    await screen.findByTestId('lien-rules-modal')
    const strip = await screen.findByTestId('lien-rules-job')
    // Our schedule after a notice (v2.6574): the strip and whose rule each day is, under the job's dates.
    expect(screen.getByTestId('lien-rules-schedule').textContent).toContain('day 10 the attorney’s letter is due')
    expect(screen.getByTestId('lien-rules-schedule-sources').textContent).toContain('counsel’s rule')
    // The lien month (punch list #235, PR 1): the owner's days under the schedule.
    expect(screen.getByTestId('lien-rules-month-lines').textContent).toContain('reminders on days 1 to 5, notices on days 6 to 9, liens on days 10 to 13, catch-up on the 14th and 15th, nothing scheduled from the 16th')
    expect(strip.textContent).toContain('Sub job')
    // The job's property kind is not set: the residential dates, a month earlier than commercial (v2.5031).
    expect(screen.getByTestId('lien-rules-job-notice').textContent).toBe('Sep 15')
    expect(screen.getByTestId('lien-rules-job-lien').textContent).toBe('Oct 15')
    const lit = screen.getByTestId('lien-rules-body').querySelector('table[data-live-dates] tr[data-lit="yes"]')
    expect(lit?.firstElementChild?.textContent).toBe('July')
  })
  it('a phone folds the steps to one strip and puts the papers in one bar (v2.4398); the dropped steps carry no lientooling.com door (v2.4403)', async () => {
    const before = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: query.includes('max-width: 640px'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const onClose = vi.fn()
      renderWithProviders(<LienInstrumentsModal {...baseProps} onClose={onClose} job={job()} />)
      await waitFor(() => expect(document.querySelector('[data-lien-window-fold-strip]')).toBeTruthy())
      expect(document.querySelector('[data-lien-window-timeline]')).toBeNull()
      expect(document.querySelector('[data-lien-window-fold-strip]')!.textContent).toMatch(/^Next /)
      const bar = document.querySelector('[data-lien-window-papers]')!
      expect([...bar.querySelectorAll('[role="tab"]')].map((t) => t.textContent)).toEqual(['Demand letter', '§ 53.056 notice', 'Retainage', 'Lien affidavit'])
      expect(bar.querySelector('[aria-selected="true"]')?.textContent).toBe('Demand letter')
      fireEvent.click(screen.getByRole('tab', { name: '§ 53.056 notice' }))
      expect(bar.querySelector('[aria-selected="true"]')?.textContent).toBe('§ 53.056 notice')
      expect(screen.getByTestId('lien-rules-door')).toBeTruthy()
      fireEvent.click(document.querySelector('[data-lien-window-fold-strip]')!)
      expect(document.querySelector('[data-lien-window-fold-panel]')).toBeTruthy()
      expect(screen.queryByText(/lientooling/)).toBeNull()
      // the grey behind the steps closes the steps, never the window
      fireEvent.click(document.querySelector('[data-lien-window-fold-scrim]')!)
      expect(document.querySelector('[data-lien-window-fold-panel]')).toBeNull()
      expect(onClose).not.toHaveBeenCalled()
      // the Demand letter's foot (v2.4409): four doors in two rows, no Cancel beside ×, and the email panel stands in for the row while it is open
      fireEvent.click(screen.getByRole('tab', { name: 'Demand letter' }))
      const foot = () => document.querySelector('[data-demand-foot]') as HTMLElement | null
      expect(foot()!.style.display).toBe('grid')
      expect([...foot()!.querySelectorAll('button')].map((b) => b.textContent!.replace(/ · \d+ documents$/, ''))).toEqual(['Print packet', 'Download PDF', 'Email with the PDF…', 'Save & record send…'])
      expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Email with the PDF…' }))
      expect(document.querySelector('[data-demand-email]')).toBeTruthy()
      expect(foot()).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(document.querySelector('[data-demand-email]')).toBeNull()
      expect(foot()).toBeTruthy()
      // Save & record send… is a sheet over the whole card (v2.4414): no panel at the foot, the job named on it, Back to the letter
      fireEvent.click(screen.getByRole('button', { name: 'Save & record send…' }))
      const sheet = document.querySelector('[data-lien-record-sheet="demand"]') as HTMLElement
      expect(sheet).toBeTruthy()
      expect(document.querySelector('[data-demand-record-panel]')).toBeNull()
      expect(foot()).toBeNull()
      expect(sheet.querySelector('[data-lien-record-summary]')!.textContent).toMatch(/^Demand letter · \$/)
      expect(sheet.querySelector('[data-lien-record-summary]')!.textContent).toContain('Service Visit — 628 Tarrow Rd (HCP 4102)')
      expect(sheet.querySelectorAll('[aria-pressed]').length).toBe(4)
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      expect(document.querySelector('[data-lien-record-sheet="demand"]')).toBeNull()
      expect(foot()).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    } finally {
      window.matchMedia = before
    }
  })

  it('on a computer the header folds by its own press and never under a scroll, and folded it keeps the next step and its press (v2.9088, finding 803)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy())
    const card = document.querySelector('[data-lien-window-card]') as HTMLElement
    const head = card.querySelector('[data-lien-window-head]') as HTMLElement
    const fold = card.querySelector('[data-lien-window-head-fold]') as HTMLButtonElement
    // The title line, the fold's press and × are the header's first child: the fold hides every other child and leaves these.
    const top = head.firstElementChild as HTMLElement
    expect(top.hasAttribute('data-lien-window-head-top')).toBe(true)
    expect(top.contains(fold)).toBe(true)
    expect(top.querySelector('h2')!.textContent).toContain('Liens on job')
    expect(top.querySelector('[aria-label="Close"]')).toBeTruthy()
    // The press is a full-height target (v2.9117, finding 733): it was as tall as its words, 16 px. The margin gives the height back to the title line.
    expect(fold.style.minHeight).toBe('28px')
    expect(fold.style.padding).toBe('0px 8px')
    expect(fold.style.margin).toBe('-6px 0px')
    expect(fold.textContent).toContain('Hide the steps')
    expect(head.getAttribute('data-folded')).toBeNull()
    expect(fold.textContent).toContain('Hide the steps')
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    expect(card.querySelector('[data-lien-window-next-line]')).toBeNull()
    // The paper under the header: a long one in a laptop's window.
    const paper = [...card.children].find((c) => c !== head && (c as HTMLElement).style.overflowY === 'auto') as HTMLElement
    Object.defineProperty(paper, 'scrollHeight', { value: 4000, configurable: true })
    Object.defineProperty(paper, 'clientHeight', { value: 300, configurable: true })
    const scrollTo = (el: HTMLElement, top: number) => fireEvent.scroll(el, { target: { scrollTop: top } })
    // Way 2 of finding 803: the steps' band and the papers' bar are drawn inside the paper's own scroll, so they slide away with it. The title line stays.
    const band = card.querySelector('[data-lien-window-band]') as HTMLElement
    expect(paper.contains(band)).toBe(true)
    expect(head.contains(band)).toBe(false)
    expect(band.contains(card.querySelector('[data-lien-window-timeline]'))).toBe(true)
    expect(paper.firstElementChild!.hasAttribute('data-lien-window-head-slot')).toBe(true)
    expect(paper.firstElementChild!.contains(band)).toBe(true)
    // The slot draws no box of its own: a sticky bar cannot leave its parent's box, and a 343 px slot let the bar scroll away with the band (seen in a browser, 2026-12-02).
    expect((paper.firstElementChild as HTMLElement).style.display).toBe('contents')
    expect(band.style.flexShrink).toBe('0')
    // The pane is a column: the band, the bar, then the paper's two columns in one row that takes the rest, so a short paper shows no gap between them.
    expect(paper.style.flexDirection).toBe('column')
    expect((paper.lastElementChild as HTMLElement).hasAttribute('data-lien-window-paper-columns')).toBe(true)
    const stuck = card.querySelector('[data-lien-window-papers-stuck]') as HTMLElement
    expect(paper.contains(stuck)).toBe(true)
    expect(stuck.style.position).toBe('sticky')
    expect(stuck.style.top).toBe('0px')
    expect(stuck.style.flexShrink).toBe('0')
    expect(stuck.textContent).toContain('Demand letter')
    expect(band.style.display).toBe('')
    // A scroll of the paper folds nothing (finding 803): the fold gave the paper the header's height and everything under the pointer leapt.
    scrollTo(paper, 30)
    expect(head.getAttribute('data-folded')).toBeNull()
    scrollTo(paper, 60)
    expect(head.getAttribute('data-folded')).toBeNull()
    scrollTo(paper, 2400)
    expect(head.getAttribute('data-folded')).toBeNull()
    expect(fold.textContent).toContain('Hide the steps')
    // Its own press folds it.
    fireEvent.click(fold)
    expect(head.getAttribute('data-folded')).toBe('yes')
    expect(fold.textContent).toContain('Show the steps')
    // Folded by its press, the band is hidden where it stands and the papers' bar stays.
    expect(band.style.display).toBe('none')
    expect(paper.contains(stuck)).toBe(true)
    expect(fold.getAttribute('aria-expanded')).toBe('false')
    // Folded, the next step and its press sit under the title, inside the part that stays.
    const line = card.querySelector('[data-lien-window-next-line]') as HTMLElement
    expect(top.contains(line)).toBe(true)
    expect((line.textContent ?? '').trim().length).toBeGreaterThan(0)
    // The timeline is hidden, not unmounted: nothing of it is lost.
    expect(card.querySelector('[data-lien-window-timeline]')).toBeTruthy()
    // A box that scrolls inside the paper is not the paper: back at its own top it leaves the header folded.
    const inner = document.createElement('div')
    paper.appendChild(inner)
    Object.defineProperty(inner, 'scrollHeight', { value: 900, configurable: true })
    Object.defineProperty(inner, 'clientHeight', { value: 100, configurable: true })
    scrollTo(inner, 0)
    expect(head.getAttribute('data-folded')).toBe('yes')
    paper.removeChild(inner)
    // The paper's top does not bring it back either. The press does.
    scrollTo(paper, 0)
    expect(head.getAttribute('data-folded')).toBe('yes')
    // The fold holds from one paper's tab to the next: the reader hid the steps, and a tab is not a reason to bring them back.
    const tabs = [...card.querySelectorAll<HTMLButtonElement>('button')].filter((b) => /§ 53\.056 notice|Demand letter/.test(b.textContent ?? ''))
    expect(tabs.length).toBeGreaterThan(1)
    fireEvent.click(tabs[1]!)
    expect(head.getAttribute('data-folded')).toBe('yes')
    fireEvent.click(tabs[0]!)
    expect(head.getAttribute('data-folded')).toBe('yes')
    fireEvent.click(fold)
    expect(head.getAttribute('data-folded')).toBeNull()
    expect(card.querySelector('[data-lien-window-next-line]')).toBeNull()
  })

  it('on a phone the window is the whole screen, and its header folds to the title line once the paper is scrolled and by its own press (punch list #352, PR 7)', async () => {
    // A computer keeps its inset window, and opens with its header showing.
    const wide = renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-card]')).toBeTruthy())
    const wideCard = document.querySelector('[data-lien-window-card]') as HTMLElement
    expect(wideCard.style.maxHeight).toBe('min(92vh, 100%)')
    expect(wideCard.style.borderRadius).toBe('8px')
    expect(document.querySelector('[data-lien-window-head]')!.getAttribute('data-folded')).toBeNull()
    wide.unmount()

    const before = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: query.includes('max-width: 640px'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
      await waitFor(() => expect(document.querySelector('[data-lien-window-fold-strip]')).toBeTruthy())
      const card = document.querySelector('[data-lien-window-card]') as HTMLElement
      expect(card.style.maxHeight).toBe('100%')
      expect(parseFloat(card.style.borderRadius)).toBe(0)
      const head = card.querySelector('[data-lien-window-head]') as HTMLElement
      const fold = card.querySelector('[data-lien-window-head-fold]') as HTMLButtonElement
      expect(head.getAttribute('data-folded')).toBeNull()
      expect(fold.getAttribute('aria-expanded')).toBe('true')
      expect(fold.getAttribute('aria-label')).toBe('Hide the next step and the job’s details')
      expect(fold.style.width).toBe('44px')
      // The paper under the header: a long one in a short window.
      const paper = [...card.children].find((c) => c !== head && (c as HTMLElement).style.overflowY === 'auto') as HTMLElement
      Object.defineProperty(paper, 'scrollHeight', { value: 4000, configurable: true })
      Object.defineProperty(paper, 'clientHeight', { value: 225, configurable: true })
      const scrollTo = (el: HTMLElement, top: number) => fireEvent.scroll(el, { target: { scrollTop: top } })
      scrollTo(paper, 30)
      expect(head.getAttribute('data-folded')).toBeNull()
      scrollTo(paper, 60)
      expect(head.getAttribute('data-folded')).toBe('yes')
      expect(fold.getAttribute('aria-expanded')).toBe('false')
      expect(fold.getAttribute('aria-label')).toBe('Show the next step and the job’s details')
      // The papers' bar sliding sideways is not the paper: it leaves the header as it is.
      scrollTo(document.querySelector('[data-lien-window-papers]') as HTMLElement, 0)
      expect(head.getAttribute('data-folded')).toBe('yes')
      // Back at the paper's top the header returns.
      scrollTo(paper, 0)
      expect(head.getAttribute('data-folded')).toBeNull()
      // Folded by its own press, a scroll to the top does not bring it back; the press does.
      fireEvent.click(fold)
      expect(head.getAttribute('data-folded')).toBe('yes')
      scrollTo(paper, 0)
      expect(head.getAttribute('data-folded')).toBe('yes')
      fireEvent.click(fold)
      expect(head.getAttribute('data-folded')).toBeNull()
      // Another paper opens with its header showing.
      scrollTo(paper, 60)
      expect(head.getAttribute('data-folded')).toBe('yes')
      fireEvent.click(screen.getByRole('tab', { name: '§ 53.056 notice' }))
      await waitFor(() => expect(head.getAttribute('data-folded')).toBeNull())
    } finally {
      window.matchMedia = before
    }
  })

  it('the LAST WORK stop’s press opens the last day’s line under the timeline with the window that shows what moves over it; closed with nothing saved, the line folds away (v2.4735, punch list #399)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-timeline-last-work-door]')).toBeTruthy())
    // The window renders again while its reads land; a door found on the first frame can be detached by the time it is
    // pressed (a flake on a loaded CI runner, 2026-10-27). Let the reads settle, then press the door that is there now.
    await settle()
    const door = document.querySelector('[data-lien-timeline-last-work-door]') as HTMLButtonElement
    // The job has no clock hours, so its month is a stand-in: the press reads set the day › since v2.7684 (change › over hours or a hand day).
    expect(door.textContent).toBe('set the day ›')
    expect(document.querySelector('[data-lien-window-last-work]')).toBeNull()
    fireEvent.click(door)
    // The window is up at once, the day to pick inside it: the line has no editor box of its own since punch list #399.
    expect(await screen.findByTestId('lien-last-work-confirm')).toBeTruthy()
    expect(document.querySelector('[data-lien-window-last-work]')).toBeTruthy()
    expect(document.querySelector('[data-lien-timeline-last-work-door]')).toBeNull()
    fireEvent.click(within(screen.getByTestId('lien-last-work-confirm')).getByRole('button', { name: 'Close' }))
    expect(screen.queryByTestId('lien-last-work-confirm')).toBeNull()
    expect(document.querySelector('[data-lien-window-last-work]')).toBeNull()
    expect(document.querySelector('[data-lien-timeline-last-work-door]')).toBeTruthy()
  })

  it('reads a day set by hand on its timeline, and the By date door opens it with the window up (v2.4735)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ created_at: '2026-02-03T15:00:00Z', last_work_date: null, lien_last_work_on: '2026-08-11', lien_last_work_note: 'The crew’s last trip' })} openLastWork />)
    await waitFor(() => expect(document.querySelector('[data-lien-timeline-step="last_work"]')).toBeTruthy())
    const stop = document.querySelector('[data-lien-timeline-step="last_work"]') as HTMLElement
    expect(stop.textContent).toContain('Aug 2026')
    expect(stop.textContent).not.toMatch(/creation/)
    // The window opens on the day set by hand, with the reason already saved.
    const win = screen.getByTestId('lien-last-work-confirm')
    expect((within(win).getByLabelText('Last day of work') as HTMLInputElement).value).toBe('2026-08-11')
    expect((within(win).getByLabelText('Why the last day is set by hand') as HTMLInputElement).value).toBe('The crew’s last trip')
  })

  it('a day set by hand keeps its line in the window, with the press that takes it off and no window over it (finding 1009)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ created_at: '2026-02-03T15:00:00Z', last_work_date: null, lien_last_work_on: '2026-08-11', lien_last_work_note: 'The crew’s last trip' })} />)
    await waitFor(() => expect(document.querySelector('[data-lien-timeline-step="last_work"]')).toBeTruthy())
    await settle()
    // Reopened, with no press yet: the line stands, so *press the day* has a day to press.
    const line = document.querySelector('[data-lien-window-last-work]') as HTMLElement
    expect(line).toBeTruthy()
    expect(within(line).getByTestId('lien-last-work').getAttribute('data-source')).toBe('hand')
    expect(screen.queryByTestId('lien-last-work-confirm')).toBeNull()
    // The strip's own press still opens the window that changes the day.
    fireEvent.click(document.querySelector('[data-lien-timeline-last-work-door]') as HTMLButtonElement)
    expect(await screen.findByTestId('lien-last-work-confirm')).toBeTruthy()
  })

  it('names the next step above the papers, with its door, and links to Release of Lien (punch list #82)', async () => {
    const onOpenLienDesk = vi.fn()
    const onOpenRelease = vi.fn()
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} onOpenLienDesk={onOpenLienDesk} onOpenRelease={onOpenRelease} />)
    await settle()
    expect(screen.getByRole('dialog', { name: /^Liens on job / })).toBeTruthy()
    // v2.4693: the step is said once, in the timeline's verdict band, with its door at the right; the box under the strip is a phone's.
    const card = await waitFor(() => {
      const el = document.querySelector('[data-lien-timeline-verdict]') as HTMLElement | null
      expect(el).toBeTruthy()
      return el!
    })
    expect(card.textContent).toContain('Next on the path')
    expect(document.querySelector('[data-lien-window-next-step]')).toBeNull()
    const door = card.querySelector('[data-lien-window-next-step-button]') as HTMLButtonElement | null
    if (door) {
      fireEvent.click(door)
      // A notice step goes to the desk on this job; any other step switches this window's tab.
      if (/Lien desk/.test(door.textContent ?? '')) expect(onOpenLienDesk).toHaveBeenCalledWith(job().id, expect.stringMatching(/notice|retainage/))
    }
    fireEvent.click(within(document.querySelector('[data-lien-window-waivers]') as HTMLElement).getByRole('button', { name: 'Waivers are their own paper ›' }))
    expect(onOpenRelease).toHaveBeenCalledTimes(1)
  })

  it('the header names the desk’s step on a notice in work when the opener hands it over (v2.7077)', async () => {
    const verdict = async () =>
      waitFor(() => {
        const el = document.querySelector('[data-lien-timeline-verdict]') as HTMLElement | null
        expect(el?.textContent).toMatch(/notice/)
        return el!
      })
    // Made and billed today, with no clock hours: this month's notice window is open whatever day the suite runs.
    // The bill carries today too, since a job nobody clocked on is dated from its sent, unpaid bill (v2.7224).
    const fresh = () => {
      const now = new Date().toISOString()
      return job({ created_at: now, last_work_date: null, invoices: [{ ...INV, billed_at: now, sent_to_customer_at: now }] })
    }
    const first = renderWithProviders(<LienInstrumentsModal {...baseProps} job={fresh()} />)
    await settle()
    // With no word from the desk and the month still running (finding 1011), the band says when the notice opens
    // and draws no press to a list that does not hold the job yet.
    const waiting = await verdict()
    expect(waiting.textContent).toMatch(/Nothing due yet\./)
    expect(waiting.textContent).toMatch(/The \w+ notice opens /)
    expect(waiting.textContent).not.toMatch(/Draft the/)
    expect(waiting.querySelector('[data-lien-window-next-step-button]')).toBeNull()
    first.unmount()
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={fresh()} deskNotice={{ state: 'printed', holdUntil: null }} />)
    await settle()
    const card = await verdict()
    expect(card.textContent).toMatch(/Enter mail numbers for the \w+ notice/)
    expect(card.textContent).toContain('the envelope’s certified number to be typed in')
    expect(card.textContent).not.toMatch(/Draft the/)
  })

  it('a notice sent for approval names the leader in the header, as the row does (punch list #335)', async () => {
    const verdict = async () =>
      waitFor(() => {
        const el = document.querySelector('[data-lien-timeline-verdict]') as HTMLElement | null
        expect(el?.textContent).toMatch(/Approve the \w+ notice/)
        return el!
      })
    const fresh = () => {
      const now = new Date().toISOString()
      return job({ created_at: now, last_work_date: null, invoices: [{ ...INV, billed_at: now, sent_to_customer_at: now }] })
    }
    // An opener with no name to give: the words from before.
    const first = renderWithProviders(<LienInstrumentsModal {...baseProps} job={fresh()} deskNotice={{ state: 'awaiting', holdUntil: null }} />)
    await settle()
    expect((await verdict()).textContent).toContain('the leader’s approval of the notice')
    first.unmount()
    // Rosa is a made-up leader; the office is signed in, so the header names her.
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={fresh()} deskNotice={{ state: 'awaiting', holdUntil: null }} deskLeader="Rosa" />)
    await settle()
    const card = await verdict()
    expect(card.textContent).toContain('Rosa’s approval of the notice')
    expect(card.textContent).not.toContain('the leader’s approval')
  })

  it('the header names the desk’s step on an affidavit in work, and its button opens the desk’s Affidavits list (v2.7187, punch list #335, row 2)', async () => {
    const verdict = async (re: RegExp) =>
      waitFor(() => {
        const el = document.querySelector('[data-lien-timeline-verdict]') as HTMLElement | null
        expect(el?.textContent).toMatch(re)
        return el!
      })
    // An original contractor sends no notice, so the affidavit is the next paper while its window is open. The window
    // counts from the fixture's bill (Aug 18, 2026, residential: open to Nov 15), so the case pins its day inside it;
    // read from the real clock it began failing on Nov 16, 2026. Only Date is faked, so waitFor's timers stay real.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-01T15:00:00Z'))
    try {
      const direct = () => job({ created_at: new Date().toISOString(), last_work_date: null, gc_customer_id: null, gcCustomer: null })
      const first = renderWithProviders(<LienInstrumentsModal {...baseProps} job={direct()} />)
      await settle()
      expect((await verdict(/affidavit/)).textContent).toMatch(/File the affidavit/)
      first.unmount()
      const onOpenLienDesk = vi.fn()
      const second = renderWithProviders(<LienInstrumentsModal {...baseProps} job={direct()} onOpenLienDesk={onOpenLienDesk} deskAffidavit={{ state: 'to_draft', missing: [], holdUntil: null }} />)
      await settle()
      const card = await verdict(/Draft the affidavit/)
      expect(card.textContent).toContain('the affidavit to be drafted')
      expect(card.textContent).not.toMatch(/File the affidavit/)
      fireEvent.click(document.querySelector('[data-lien-window-next-step-button]') as HTMLElement)
      expect(onOpenLienDesk).toHaveBeenCalledWith(expect.any(String), 'affidavit')
      second.unmount()
      // Finding 1035: a draft that stands reads in the window as it does on History and the desk.
      const third = renderWithProviders(<LienInstrumentsModal {...baseProps} job={direct()} deskAffidavit={{ state: 'to_draft', missing: [], holdUntil: null, drafted: true }} />)
      await settle()
      const sendCard = await verdict(/Send the affidavit for approval/)
      expect(sendCard.textContent).toContain('the affidavit to be sent for approval')
      expect(sendCard.textContent).not.toMatch(/Draft the affidavit/)
      third.unmount()
      renderWithProviders(<LienInstrumentsModal {...baseProps} job={direct()} deskAffidavit={{ state: 'needs_property', missing: ['homestead_answer'], holdUntil: null }} />)
      await settle()
      const held = await verdict(/Answer the homestead question, then file the affidavit/)
      expect(held.textContent).toContain('a yes or a no on the homestead question')
    } finally {
      vi.useRealTimers()
    }
  })

  it('demands of the GC the bill went to, points the owner to the notice, and lists the bill as sent', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await settle()
    expect(screen.getByRole('dialog', { name: /^Liens on job / })).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/the GC on the job/)).toBeTruthy())
    const debtor = document.querySelector('[data-demand-debtor]') as HTMLElement
    expect(debtor.textContent).toContain('RLC- Dunmere Mallin')
    expect(debtor.textContent).toContain('needs a mailing address')
    expect(debtor.textContent).toContain('The bill was addressed to the GC, so the demand goes there too.')
    // the tab and the door in the debtor block: the tab is a tab since v2.9242 (finding 833)
    expect(screen.getAllByRole('tab', { name: '§ 53.056 notice' }).length).toBe(1)
    expect(screen.getAllByRole('button', { name: '§ 53.056 notice' }).length).toBe(1)
    // The homeowner is not the debtor.
    expect(debtor.textContent).not.toContain('Rilvo')

    const stmt = document.querySelector('[data-demand-statement]') as HTMLElement
    expect(stmt.textContent).toContain('#1 — sent August 18, 2026 · due September 5, 2026')
    expect(stmt.textContent).toContain('Service Visit (HCP #4102) Added gas line and a second line under the porch.')
    expect(stmt.textContent).toContain('Balance due$1,500.00')
    expect(stmt.textContent).toContain('Fix it on the bill')

    // The preview: the subject names the bill's number, the box the balance; no id fragment.
    expect(screen.getByText('Final demand for payment')).toBeTruthy()
    expect(screen.getByText('Invoice #1')).toBeTruthy()
    expect((document.querySelector('[data-demand-amount-box]') as HTMLElement).textContent).toContain('Balance due$1,500.00')
    expect(screen.getByText('Statement of account')).toBeTruthy()
    expect(screen.queryByText(/Details of Debt/)).toBeNull()

    // Exhibits (v2.3429): the invoice always, no agreement on this job, the delivery record by switch — named on the letter and drawn under it.
    const enclosed = document.querySelector('[data-demand-enclosed]') as HTMLElement
    expect(enclosed.textContent).toContain('Exhibit A · Invoice #1, as sent August 18, 2026')
    expect(enclosed.textContent).toContain('always')
    expect(enclosed.textContent).toContain('Signed agreement — none on this job')
    // The labels run in order: with no agreement the delivery record is B, never C over a missing B.
    expect(enclosed.textContent).toContain('Exhibit B · Delivery record')
    expect(screen.getByText('The invoice is enclosed as Exhibit A and the delivery record as Exhibit B. All payments and credits have been allowed.')).toBeTruthy()
    expect(document.querySelector('[data-demand-exhibit="A"]')).toBeTruthy()
    expect(document.querySelector('[data-demand-exhibit="B"]')).toBeTruthy()
    expect(document.querySelector('[data-demand-exhibit="C"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Print packet' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Download PDF · 3 documents' })).toBeTruthy()
  })

  it('carries the bill’s pay code in the amount box, by a tick that starts on; a paper bill offers none (v2.4849, in the box since v2.7086)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ invoices: [{ ...INV, stripe_invoice_id: 'in_878a' }] })} />)
    await settle()
    await waitFor(() => expect(document.querySelector('[data-demand-amount-box]')).toBeTruthy())
    const tick = screen.getByRole('checkbox', { name: /^Pay codes/ }) as HTMLInputElement
    expect(tick.checked).toBe(true)
    expect(tick.closest('label')!.textContent).toContain('one code in the amount box')
    // Letter-first: one code is a cell of the box, and there is no band under it.
    const code = document.querySelector('[data-demand-amount-box] [data-demand-pay-code]') as HTMLElement
    expect(code).toBeTruthy()
    expect(document.querySelector('[data-demand-pay-codes]')).toBeNull()
    // The box's code has no small Pay online label since v2.8549 (punch list #333): the code, Scan to pay and the address.
    expect(code.textContent).not.toContain('Pay online')
    expect(code.textContent).toContain('Scan to pay')
    expect(code.textContent).toContain('clicktooling.com/pay/inv-4102')
    // The letter ends before the account: the signature, then the break, then the statement.
    const brk = document.querySelector('[data-demand-page-break]') as HTMLElement
    expect(brk).toBeTruthy()
    expect(brk.previousElementSibling!.textContent).not.toContain('Statement of account')
    expect(brk.nextElementSibling!.textContent).toContain('Statement of account')
    fireEvent.click(tick)
    expect(document.querySelector('[data-demand-pay-code]')).toBeNull()
    cleanup()
    // A paper bill has no payment page: the tick is greyed and the letter carries no codes.
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await settle()
    await waitFor(() => expect(document.querySelector('[data-demand-amount-box]')).toBeTruthy())
    expect(document.querySelector('[data-demand-pay-codes-none]')!.textContent).toContain('not offered')
    expect(document.querySelector('[data-demand-pay-codes]')).toBeNull()
  })

  it('names its basis on every line (v2.3433): the fee clock, the court, the interest, and a greyed lien line with the reason', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-demand-fee-clock]')).toBeTruthy())
    expect((document.querySelector('[data-demand-fee-clock]') as HTMLElement).textContent).toContain('30 days after this letter')
    // No approved work month on this job → the Chapter 53 line is not offered, and says why.
    const blocked = document.querySelector('[data-demand-lien-blocked]') as HTMLElement
    expect(blocked.textContent).toContain('not offered — no approved work month')
    expect(screen.getByText(/is within the \$20,000 limit/)).toBeTruthy()
    expect(screen.getByText(/Prop\. Code § 28\.004 — the bill was a written payment request; from September 23, 2026/)).toBeTruthy()
    // The letter itself.
    expect(screen.getByText(/we will also seek our attorney's fees under Texas Civil Practice and Remedies Code § 38\.001/)).toBeTruthy()
    expect(screen.getByText(/bears interest at 1\.5 percent per month from September 23, 2026 under § 28\.004/)).toBeTruthy()
    expect(screen.queryByText(/mechanic's lien under Chapter 53 of the Texas Property Code/)).toBeNull()
    expect(screen.queryByText(/late fees and interest may continue/)).toBeNull()
  })

  // v2.3515: the § 31.04 gate reads every payment on the job, not the letter's claim sum.
  it('a payment on the job — even on another bill — makes the theft-of-services report not applicable', async () => {
    const paidElsewhere = job({ payments: [{ id: 'p1', job_id: 'job-4102', invoice_id: 'inv-other', amount: 8000, paid_on: '2026-06-04', sequence_order: 0 }] })
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={paidElsewhere} />)
    await waitFor(() => expect(screen.getByText(/not applicable — payments have been made on this job/)).toBeTruthy())
    // The letter's own claim still reads the covered bill in full: the $8,000 is another bill's.
    expect(screen.getByText(/Nothing has been paid\./)).toBeTruthy()
  })

  it('a single-bill job with an unlinked payment claims the difference, and the gate closes', async () => {
    const paidUnlinked = job({ payments: [{ id: 'p1', job_id: 'job-4102', invoice_id: null, amount: 1000, paid_on: '2026-08-20', sequence_order: 0 }] })
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={paidUnlinked} />)
    await waitFor(() => expect(screen.getByText(moneyText(/\$1,000\.00 has been paid and \$500\.00 remains\./))).toBeTruthy())
    expect(screen.getByText(/not applicable — payments have been made on this job/)).toBeTruthy()
  })

  it('no payments at all leaves the theft-of-services report available (and off)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(screen.getByText(/available — no payments made on this job/)).toBeTruthy())
  })

  it('offers Email with the PDF as a second channel, prefilled with the payer email (v2.3436)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ gc_customer_id: null, gcCustomer: null, bill_to_party: 'customer' })} />)
    await waitFor(() => expect(screen.getByText(/the customer on the job/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Email with the PDF…' }))
    const sheet = document.querySelector('[data-demand-email]') as HTMLElement
    expect(sheet.textContent).toContain('A second channel, not the only one')
    expect((sheet.querySelector('input[type="email"]') as HTMLInputElement).value).toBe('rilvo@example.test')
    expect(screen.getByRole('button', { name: 'Send · 3 documents' })).toBeTruthy()
  })

  it('Download PDF says it is downloading at its resting width, then goes back (v2.4584)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    const btn = await screen.findByRole('button', { name: /^Download PDF · \d+ documents$/ })
    expect(btn.getAttribute('data-action-phase')).toBe('idle')
    fireEvent.click(btn)
    expect(btn.getAttribute('data-action-phase')).toBe('busy')
    expect(btn.textContent).toContain('Downloading…')
    // The resting words stay in the layout, hidden, so the button does not change size.
    expect(btn.textContent).toMatch(/Download PDF · \d+ documents/)
    expect((btn as HTMLButtonElement).disabled).toBe(true)
    // The hold is deliberate (1.5 s, then 2 s of Downloaded); a build that fails in jsdom returns at once.
    await waitFor(() => expect(btn.getAttribute('data-action-phase')).toBe('idle'), { timeout: 6000 })
    expect((btn as HTMLButtonElement).disabled).toBe(false)
  }, 10000)

  it('Print packet says it is opening at its resting width, and a blocked popup puts it straight back (v2.4584)', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    const btn = await screen.findByRole('button', { name: 'Print packet' })
    expect(btn.getAttribute('data-action')).toBe('print')
    fireEvent.click(btn)
    expect(btn.getAttribute('data-action-phase')).toBe('busy')
    expect(btn.textContent).toContain('Opening…')
    expect(btn.textContent).toContain('Print packet')
    await waitFor(() => expect(btn.getAttribute('data-action-phase')).toBe('idle'), { timeout: 6000 })
  }, 10000)

  it('the email sheet’s Send keeps its words in the layout, and the footer’s Email button is the same kind of button', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ gc_customer_id: null, gcCustomer: null, bill_to_party: 'customer' })} />)
    await waitFor(() => expect(screen.getByText(/the customer on the job/)).toBeTruthy())
    const foot = screen.getByRole('button', { name: 'Email with the PDF…' })
    expect(foot.getAttribute('data-action-phase')).toBe('idle')
    fireEvent.click(foot)
    const send = screen.getByRole('button', { name: /^Send · \d+ documents$/ })
    expect(send.getAttribute('data-action')).toBe('email-send')
    expect(send.getAttribute('data-action-phase')).toBe('idle')
  })

  it('unticking the delivery record drops its exhibit from the letter and the preview', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-demand-exhibit="B"]')).toBeTruthy())
    const boxes = (document.querySelector('[data-demand-enclosed]') as HTMLElement).querySelectorAll('input[type="checkbox"]')
    expect(boxes.length).toBe(1)
    fireEvent.click(boxes[0]!)
    await waitFor(() => expect(document.querySelector('[data-demand-exhibit="B"]')).toBeNull())
    expect(screen.getByText('The invoice is enclosed as Exhibit A. All payments and credits have been allowed.')).toBeTruthy()
  })

  it('an evening bill reads its own day on the statement, the exhibit and the notice history', async () => {
    // Marked billed and sent at 7:30 pm CDT on Oct 2 (the UTC date is Oct 3).
    const evening = makeInvoice({ ...INV, billed_at: '2026-10-03T00:30:00+00:00', sent_to_customer_at: '2026-10-03T00:30:10+00:00' })
    renderWithProviders(<LienInstrumentsModal {...baseProps} invoice={evening} job={job({ invoices: [evening] })} />)
    await settle()
    await waitFor(() => expect(document.querySelector('[data-demand-statement]')).toBeTruthy())
    expect((document.querySelector('[data-demand-statement]') as HTMLElement).textContent).toContain('#1 — sent October 2, 2026')
    expect((document.querySelector('[data-demand-enclosed]') as HTMLElement).textContent).toContain('Exhibit A · Invoice #1, as sent October 2, 2026')
    await waitFor(() => expect(screen.getByText('October 2, 2026 — Invoice sent')).toBeTruthy())
  })

  it('a bill addressed to the customer is demanded of the customer, with no notice pointer', async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job({ gc_customer_id: null, gcCustomer: null, bill_to_party: 'customer' })} />)
    await waitFor(() => expect(screen.getByText(/the customer on the job/)).toBeTruthy())
    const debtor = document.querySelector('[data-demand-debtor]') as HTMLElement
    expect(debtor.textContent).toContain('Rilvo Sorn Zelmar & Kestmere Quillan Fenna')
    expect(debtor.textContent).not.toContain('§ 53.056')
  })

  it("a stop's title on the timeline opens the window on what that stop sends; Esc closes it alone (v2.4793)", async () => {
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} />)
    await waitFor(() => expect(document.querySelector('[data-lien-window-timeline] [data-lien-timeline-stop-door]')).toBeTruthy())
    const door = document.querySelector('[data-lien-window-timeline] [data-lien-timeline-stop-door="affidavit"]') as HTMLButtonElement
    fireEvent.click(door)
    expect(screen.getByTestId('lien-stop-paper')).toBeTruthy()
    expect(screen.getByTestId('lien-stop-paper-title').textContent).toBe('The lien affidavit')
    // Nothing filed yet: the act opens the Affidavit tab here.
    expect(screen.getByTestId('lien-stop-paper-act').textContent).toBe('Open the Affidavit tab ›')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('lien-stop-paper')).toBeNull()
    expect(document.querySelector('[data-lien-window-timeline]')).toBeTruthy()
  })
})

describe('LienInstrumentsModal · the papers name the trade (v2.6118)', () => {
  it('the notice’s type of labor reads the trade from the full job read on open, since the board’s row carries none', async () => {
    vi.mocked(fetchJobWithDetailsById).mockResolvedValueOnce(job({ serviceType: { name: 'Electrical' } }) as never)
    renderWithProviders(<LienInstrumentsModal {...baseProps} job={job()} initialTab="notice" />)
    await waitFor(() => expect(document.querySelector('[data-field="laborMaterialsType"]')?.textContent).toBe('Electrical labor and materials'))
  })
})
