// @vitest-environment jsdom
/**
 * Render smokes for Put a GC on notice (v2.3470): the strip and the deciding
 * box, Step 1's owner rows (on file · public excluded · a miss the roll
 * answers with Use / Use all found), Step 2's month chips with a closed window
 * named, the reason and the three ticks, and the footer buttons by role.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_LIEN_RETAINAGE_QUEUE } from '../../lib/jobs/lienDeskRetainage'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import GcOnNoticeModal from './GcOnNoticeModal'
import { buildGcOnNotice, type GcUnpaidMonthRow } from '../../lib/jobs/gcOnNotice'
import { buildLienDeskQueue, summarizeLienDeskForNeedsYou } from '../../lib/jobs/lienDesk'
import type { GcOnNoticeData } from '../../hooks/useGcOnNoticeData'
import { resetPropertyLookupCache } from '../../lib/customers/propertyLookupCache'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
const confirmMock = vi.fn(async (_input: unknown) => ({ updated: ['addr-1016'], inserted: [], skipped: [] }))
const savePropertyKindMock = vi.fn(async (..._args: unknown[]) => {})
vi.mock('../../lib/jobs/propertyKindWrite', () => ({ savePropertyKind: (...args: unknown[]) => savePropertyKindMock(...args) }))
vi.mock('../../lib/jobs/ownerConfirmWrite', () => ({ confirmOwnerForProperty: (input: unknown) => confirmMock(input), stampOwnerConfirmed: vi.fn() }))
vi.mock('../../lib/customers/propertyLookupClient', async () => {
  const actual = await vi.importActual<typeof import('../../lib/customers/propertyLookupClient')>('../../lib/customers/propertyLookupClient')
  return {
    ...actual,
    lookupPropertyRecord: async (address: string) => ({
      ok: true,
      parcel: { propId: 'R1388', ownerName: 'HARBOR RIDGE HOMES LP', nameCare: '', legalDescription: 'Lot 9 Harbor Ridge', situsAddress: address, mailingAddress: 'PO BOX 1180, KYLE TX 78640', county: 'Hays', source: 'Hays CAD', taxYear: '2025' },
      parcelError: null,
      proposal: { found: true, county: { county: 'Hays', source: 'parcel', confidence: 'high' }, legalDescription: 'Lot 9 Harbor Ridge', ownerName: '', ownerCompany: 'HARBOR RIDGE HOMES LP', ownerMode: 'building_owner', ownerMailingAddress: 'PO BOX 1180, KYLE TX 78640', homestead: 'no', provenance: { source: 'Hays CAD', taxYear: '2025', propId: 'R1388' } },
    }),
  }
})
// The desk's writes (v2.4541, the undo): the approve path and its undo are watched; everything else is the real module.
const io = vi.hoisted(() => ({ saved: 0, drafts: [] as Array<{ itemId: string | null; jobId: string; coverNote: boolean; fields: { batchReason?: string; coverLetter?: string } }>, printed: [] as Array<{ ids: string[]; userId: string | null }>, approved: [] as string[], undone: [] as Array<{ ids: string[]; userId: string | null }>, policies: [] as Array<{ policy: string; note: string }>, unshared: [] as unknown[] }))
vi.mock('../../lib/jobs/lienDeskIo', async () => {
  const actual = await vi.importActual<typeof import('../../lib/jobs/lienDeskIo')>('../../lib/jobs/lienDeskIo')
  return {
    ...actual,
    saveLienDeskDraft: async (input: (typeof io.drafts)[number]) => {
      io.drafts.push(input)
      return `item-${(io.saved += 1)}`
    },
    approveLienDeskItem: async (id: string) => void io.approved.push(id),
    markLienDeskItemsPrinted: async (ids: string[], userId: string | null) => void io.printed.push({ ids: [...ids], userId }),
    undoLienDeskApprovals: async (ids: string[], userId: string | null) => {
      io.undone.push({ ids: [...ids], userId })
      return ids.length
    },
    setCustomerLienNoticePolicy: async (_id: string, policy: string, note: string) => void io.policies.push({ policy, note }),
  }
})
// Sign and approve (v2.5082): the leader's press signs each notice in the batch; the test watches it as an approval.
vi.mock('../../lib/jobs/lienDeskSignIo', () => ({
  signLienDeskItem: async ({ itemId }: { itemId: string }) => {
    io.approved.push(itemId)
    return { ok: true, signedAtIso: '2026-10-09T19:14:00Z' }
  },
}))
vi.mock('../../lib/jobsDocuments/printWindow', async () => {
  const actual = await vi.importActual<typeof import('../../lib/jobsDocuments/printWindow')>('../../lib/jobsDocuments/printWindow')
  return { ...actual, openHtmlPrintWindow: () => true }
})
vi.mock('../../lib/jobs/ownerBillShareIo', () => ({
  shareBillsWithOwnersOfJobs: async () => ({ owners: 2, turnedOn: { jobIds: ['j994'], invoiceIds: ['inv-9'], on: true } }),
  unshareBillsTurnedOn: async (w: unknown) => void io.unshared.push(w),
}))
vi.mock('../../hooks/useLegalMatters', async () => {
  const actual = await vi.importActual<typeof import('../../hooks/useLegalMatters')>('../../hooks/useLegalMatters')
  return { ...actual, legalRpc: async () => null }
})
const hookState: { data: GcOnNoticeData | null; loading: boolean } = { data: null, loading: false }
const refetch = vi.fn()
vi.mock('../../hooks/useGcOnNoticeData', () => ({ useGcOnNoticeData: () => ({ data: hookState.data, loading: hookState.loading, refetch }) }))

const TODAY = '2026-09-14'

function row(job_id: string, work_month: string, deadline: string, extra: Partial<GcUnpaidMonthRow> = {}): GcUnpaidMonthRow {
  return { job_id, work_month, approved_hours: 8, deadline, noticed: false, open_balance: 12400, customer_id: 'c1', gc_customer_id: 'harborline', property_kind: '', has_owner: true, desk_item_id: null, desk_status: null, desk_months: null, is_billed: true, job_status: 'billed', last_work_month: work_month, ...extra }
}

type OwnerStates = Record<'j994' | 'j1016' | 'j1002' | 'j1031', 'on_file' | 'missing' | 'public' | 'unconfirmed'>

function data(owners: OwnerStates = { j994: 'on_file', j1016: 'missing', j1002: 'public', j1031: 'on_file' }): GcOnNoticeData {
  const rows = [
    row('j994', '2026-05', '2026-07-15', { open_balance: 18750, property_kind: 'residential' }),
    row('j994', '2026-08', '2026-10-15', { open_balance: 18750, property_kind: 'residential', last_work_month: '2026-08' }),
    row('j1016', '2026-07', '2026-10-15', { open_balance: 12400, has_owner: false }),
    row('j1002', '2026-07', '2026-10-15', { open_balance: 11300 }),
    row('j1031', '2026-07', '2026-10-15', { open_balance: 9800, is_billed: false, job_status: 'working' }),
  ]
  const folded = buildGcOnNotice(rows, [], (id) => owners[id as keyof OwnerStates], TODAY)
  const queue = buildLienDeskQueue(rows, [], { harborline: 'ask' }, TODAY)
  const job = (id: string, hcp: string, name: string, addr: string, addressId: string | null = null) => ({ id, hcp_number: hcp, click_number: null, job_name: name, job_address: addr, customer_id: 'c1', customer_name: 'Owner', gc_customer_id: 'harborline', customer_address_id: addressId, revenue: 10000, payments_made: 0, master_user_id: null, last_work_date: null })
  const jobsById = {
    j994: job('j994', '994', 'Miller residence', '212 Kettle Dr, Buda, TX', 'addr-kettle'),
    j1016: job('j1016', '1016', 'Lot 9 Harbor Ridge', '1388 Ridgeline Ct, Kyle, TX', 'addr-ridge'),
    j1002: job('j1002', '1002', 'Kyle fire station 3', '800 W Center St, Kyle, TX'),
    j1031: job('j1031', '1031', 'Lot 14 Harbor Ridge', '1401 Ridgeline Ct, Kyle, TX', 'addr-ridge'),
  }
  const ownerRow = (jobId: string) => {
    const j = jobsById[jobId as keyof typeof jobsById]
    return { jobId, hcpNumber: j.hcp_number, clickNumber: '', jobAddress: j.job_address, status: 'billed', customerId: 'c1', customerName: 'Owner', gcCustomerId: 'harborline', gcName: 'Harborline Builders', customerAddressId: null, hasOwner: jobId !== 'j1016', ownerConfirmed: jobId !== 'j1016', propertyKind: '', firstWorkMonth: '2026-07', firstDeadline: '2026-10-15', firstMonthFromCreation: false }
  }
  return {
    gc: { id: 'harborline', name: 'Harborline Builders', address: '1900 Kohlers Crossing, Kyle TX', email: 'ap@harborline.test', policy: 'ask', policyNote: '' },
    gcTerms: 'standard',
    rows,
    jobs: folded.jobs,
    summary: folded.summary,
    desk: { queue, summary: summarizeLienDeskForNeedsYou(queue), rows, items: [], affidavits: { entries: [], piles: { needs_property: [], needs_notice: [], to_draft: [], awaiting: [], ready: [], held: [], filed: [], missed: [] }, counts: { needs_property: 0, needs_notice: 0, to_draft: 0, awaiting: 0, ready: 0, held: 0, filed: 0, missed: 0 } }, affidavitRows: [],
    retainage: EMPTY_LIEN_RETAINAGE_QUEUE(),
    retainageRows: [], letterTwoByJob: {}, ownerCallByJob: {}, jobsById, gcsById: {}, addressesById: {}, ownerByJob: {}, promisesByJob: {}, gcsWithPriorNotice: new Set(), gcsHeldBefore: new Set() , claimCorrectionsByJob: {}, affidavitMonthsByJob: {}, filingsByJob: {},},
    ownerRowByJob: { j994: ownerRow('j994'), j1016: ownerRow('j1016'), j1002: ownerRow('j1002'), j1031: ownerRow('j1031') },
    countyByJob: { j994: 'Hays' },
    workByJob: {},
    ownerLineByJob: { j994: 'D. & A. Miller · mail to 212 Kettle Dr, Buda', j1002: 'City of Kyle · mail to PO Box 40, Kyle', j1031: 'Harbor Ridge Homes LP · mail to PO Box 1180, Kyle' },
    gcHasPriorNotice: false,
    gcHeldBefore: false,
    promise: null,
    legalMatterJobIds: [],
    legalMatterExists: false,
  }
}

const baseProps = { open: true, gcId: 'harborline', onClose: () => {}, todayYmd: TODAY, authUserId: 'u1', authName: 'Taunya', issuer: null, signerNameFor: () => 'Malachi Whites, Master Plumber', onOpenEditJob: () => {}, onChanged: () => {} }

afterEach(() => {
  cleanup()
  resetPropertyLookupCache()
  confirmMock.mockClear()
  io.saved = 0
  io.drafts = []
  io.approved = []
  io.printed = []
  io.undone = []
  io.policies = []
  io.unshared = []
})

const fixture = (id: string, job_id: string, name: string, price: number, invoice_id: string | null = null, sequence_order = 0) =>
  ({ id, job_id, name, line_unit_price: price, count: 1, invoice_id, sequence_order, stage_kind: null, progress_pct: null, shared_with_gc: false, line_kind: 'work' }) as never
const invoice = (id: string, job_id: string, amount: number, status: string) => ({ id, job_id, amount, status, sequence_order: 0, billed_at: '2026-09-01T00:00:00Z', is_primary_rtb_bundle: false }) as never

describe('GcOnNoticeModal', () => {
  it('the jobs band (v2.3819): groups by the stage on record, says what looks wrong, and a chip, a line and the row are doors', async () => {
    const d = data()
    d.workByJob = {
      j1031: { status: 'working', pctComplete: null, fixtures: [fixture('f1', 'j1031', 'Rough In', 6000), fixture('f2', 'j1031', 'Top Out', 4000, null, 1)], invoices: [], payments: [] },
      j994: { status: 'billed', pctComplete: 100, fixtures: [fixture('f3', 'j994', 'Trim set complete', 10000, 'i1')], invoices: [invoice('i1', 'j994', 10000, 'billed')], payments: [] },
    }
    hookState.data = d
    const onOpenEditJob = vi.fn()
    const onOpenJob = vi.fn()
    renderWithProviders(<GcOnNoticeModal {...baseProps} onOpenEditJob={onOpenEditJob} onOpenJob={onOpenJob} authRole="master_technician" />)
    await settle()
    const band = screen.getByTestId('gc-notice-band')
    // v2.4538: the band is its title alone, no paragraph under it.
    expect(within(band).getByRole('heading', { name: 'Jobs with unpaid work under this GC' })).toBeTruthy()
    expect(band.textContent).not.toContain('Mark the record right')
    // the head line: the stages on record and how many read wrong (1016 and 1002 are billed with no percent; 1031 is working with no percent; 994 reads right)
    const head = screen.getByTestId('gc-notice-band-head').textContent ?? ''
    expect(head).toContain('Working 1 · Billed 3')
    expect(head).toContain('3 look wrong')
    expect(screen.getAllByTestId('gc-notice-band-group').map((g) => g.textContent)).toEqual([expect.stringMatching(/^Working1 job/), expect.stringMatching(/^Billed3 jobs/)])
    const rows = screen.getAllByTestId('gc-notice-band-row')
    expect(rows).toHaveLength(4)
    expect(rows.map((r) => r.dataset.stage)).toEqual(['working', 'billed', 'billed', 'billed'])
    // the Working row: no percent, no bill → an amber "set % done" that opens the job on % done
    const chips = within(rows[0]!).getAllByTestId('gc-notice-band-chip')
    expect(chips.map((c) => [c.textContent, c.dataset.tone, c.dataset.door])).toEqual([['set % done → % done', 'amber', 'pct']])
    fireEvent.click(chips[0]!)
    expect(onOpenEditJob).toHaveBeenLastCalledWith('j1031', 'pct')
    // its two lines, not started; a line opens the bill at ① Line Items
    const lines = within(rows[0]!).getAllByTestId('gc-notice-band-line')
    expect(lines.map((l) => l.textContent)).toEqual(['Rough In$6,000not started', 'Top Out$4,000not started'])
    fireEvent.click(lines[0]!)
    expect(onOpenEditJob).toHaveBeenLastCalledWith('j1031', 'line-items')
    // 994: billed, 100 %, the whole line on a sent bill → reads right
    const row994 = rows.find((r) => r.textContent?.includes('994 · Miller residence'))!
    expect(row994.dataset.wrong).toBe('no')
    expect(within(row994).getAllByTestId('gc-notice-band-line')[0]!.textContent).toBe('Trim set complete$10,000billed')
    // a bill out and no percent is red
    const row1016 = rows.find((r) => r.textContent?.includes('1016 · Lot 9'))!
    expect(within(row1016).getByTestId('gc-notice-band-chip').dataset.tone).toBe('red')
    // the row itself opens the job
    fireEvent.click(rows[0]!)
    expect(onOpenJob).toHaveBeenCalledWith('j1031')
    // v2.4545: each group's count is its own button. Working's one wrong job jumps straight to its
    // row, with no list; Billed's two open a list of those two only.
    const groupTriggers = screen.getAllByTestId('gc-notice-band-group').map((g) => within(g).getByTestId('gc-notice-band-wrong'))
    expect(groupTriggers.map((b) => [b.textContent, b.dataset.jump ?? 'no'])).toEqual([['1 looks wrong ↓', 'yes'], ['2 look wrong ▾', 'no']])
    expect(groupTriggers[0]!.getAttribute('aria-label')).toMatch(/^Working: 1 looks wrong\. Jump to 1031 · /)
    const opened = onOpenJob.mock.calls.length
    fireEvent.click(groupTriggers[0]!)
    expect(screen.queryByTestId('gc-notice-band-wrong-list')).toBeNull()
    await waitFor(() => expect(rows[0]!.dataset.flash).toBe('yes'))
    expect(onOpenJob.mock.calls.length).toBe(opened)
    fireEvent.click(groupTriggers[1]!)
    const scoped = screen.getByTestId('gc-notice-band-wrong-list')
    expect(scoped.getAttribute('aria-label')).toBe('Billed: the 2 jobs that look wrong')
    const scopedText = within(scoped).getAllByTestId('gc-notice-band-wrong-item').map((i) => i.textContent ?? '')
    expect(scopedText).toHaveLength(2)
    expect(scopedText.some((t) => t.includes('1016 · Lot 9'))).toBe(true)
    expect(scopedText.some((t) => t.includes('1031'))).toBe(false)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByTestId('gc-notice-band-wrong-list')).toBeNull()
    // fold and reorder
    fireEvent.click(within(band).getByTestId('gc-notice-band-toggle'))
    expect(screen.queryAllByTestId('gc-notice-band-row')).toHaveLength(0)
  })
  it('v2.4540 · "N look wrong" lists the jobs that look wrong; picking one unfolds the band, scrolls to its row and lights it', async () => {
    const d = data()
    d.jobs = [
      { ...d.jobs[0]!, jobId: 'j1031', jobStatus: 'working' },
      { ...d.jobs[0]!, jobId: 'j994', jobStatus: 'billed' },
      d.jobs[0]!,
    ]
    d.desk.jobsById = {
      ...d.desk.jobsById,
      j1031: { id: 'j1031', hcp_number: '1031', click_number: null, job_name: 'Lot 14', job_address: '14 Elm, Austin TX', customer_id: 'c1', gc_customer_id: 'g1', status: 'working', last_work_date: null, revenue: 10000, payments_made: 0 } as never,
      j994: { id: 'j994', hcp_number: '994', click_number: null, job_name: 'Miller residence', job_address: '9 Oak, Austin TX', customer_id: 'c2', gc_customer_id: 'g1', status: 'billed', last_work_date: null, revenue: 10000, payments_made: 0 } as never,
    }
    const fixture = (id: string, job_id: string, name: string, price: number, invoice_id: string | null = null, seq = 0) => ({ id, job_id, name, count: 1, line_unit_price: price, line_adjustment: null, percent_off: null, tax_rate_percent: null, is_fixed: false, invoice_id, sequence_order: seq }) as never
    const invoice = (id: string, job_id: string, amount: number, status: string) => ({ id, job_id, sequence_order: 0, amount, status, billed_at: '2026-08-21T12:00:00Z', created_at: '2026-08-21T12:00:00Z', stripe_invoice_id: null }) as never
    d.workByJob = {
      j1031: { status: 'working', pctComplete: null, fixtures: [fixture('f1', 'j1031', 'Rough In', 6000)], invoices: [], payments: [] },
      j994: { status: 'billed', pctComplete: 100, fixtures: [fixture('f3', 'j994', 'Trim set complete', 10000, 'i1')], invoices: [invoice('i1', 'j994', 10000, 'billed')], payments: [] },
    }
    hookState.data = d
    // The band remembers its fold per browser; the case before this one left it folded.
    localStorage.removeItem('gcNoticeBandOpen')
    const scrolled: Element[] = []
    const realScroll = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this)
    }
    try {
      renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="master_technician" />)
      await settle()
      const band = screen.getByTestId('gc-notice-band')
      // The head line's count; each group's header row has its own since v2.4545.
      const trigger = within(screen.getByTestId('gc-notice-band-head')).getByTestId('gc-notice-band-wrong')
      const wrongRows = screen.getAllByTestId('gc-notice-band-row').filter((r) => r.dataset.wrong === 'yes')
      expect(trigger.textContent).toContain(`${wrongRows.length} look${wrongRows.length === 1 ? 's' : ''} wrong`)
      expect(screen.queryByTestId('gc-notice-band-wrong-list')).toBeNull()

      // Pointing at the words opens the list: one row per wrong job, in the table's order, each with what looks wrong.
      fireEvent.mouseEnter(trigger.parentElement!)
      const list = await screen.findByTestId('gc-notice-band-wrong-list')
      const items = within(list).getAllByTestId('gc-notice-band-wrong-item')
      expect(items.map((i) => i.dataset.jobId)).toEqual(wrongRows.map((r) => r.dataset.jobId))
      expect(items[0]!.textContent).toContain('1031 · Lot 14')
      expect(items[0]!.textContent).toContain('set % done')
      // Esc closes the list and nothing else.
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(screen.queryByTestId('gc-notice-band-wrong-list')).toBeNull()
      expect(screen.getByRole('dialog', { name: 'Put a GC on notice' })).toBeTruthy()

      // A click pins it open (touch, keyboard); fold the table, then pick: the band unfolds and the row is found.
      fireEvent.click(within(band).getByTestId('gc-notice-band-toggle'))
      expect(screen.queryAllByTestId('gc-notice-band-row')).toHaveLength(0)
      fireEvent.click(trigger)
      const last = within(screen.getByTestId('gc-notice-band-wrong-list')).getAllByTestId('gc-notice-band-wrong-item').slice(-1)[0]!
      const pickedId = last.dataset.jobId!
      fireEvent.click(last)
      expect(screen.queryByTestId('gc-notice-band-wrong-list')).toBeNull()
      const lit = await waitFor(() => {
        const row = screen.getAllByTestId('gc-notice-band-row').find((r) => r.dataset.flash === 'yes')
        if (!row) throw new Error('no row lit')
        return row
      })
      expect(lit.dataset.jobId).toBe(pickedId)
      expect(scrolled).toContain(lit)
      // No other row is lit.
      expect(screen.getAllByTestId('gc-notice-band-row').filter((r) => r.dataset.flash === 'yes')).toHaveLength(1)
    } finally {
      Element.prototype.scrollIntoView = realScroll
      localStorage.removeItem('gcNoticeBandOpen')
    }
  })
  it('reads the brief and the step bar, lists the owners with the roll’s answer, names a closed window, and offers the leader Approve all', async () => {
    hookState.data = data()
    renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="master_technician" />)
    await settle()
    expect(screen.getByRole('dialog', { name: 'Put a GC on notice' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Put Harborline Builders on notice/ })).toBeTruthy()
    // the brief says the money once: 4 jobs, 3 billed · 1 not yet billed
    const brief = screen.getByTestId('gc-notice-brief')
    expect(brief.textContent).toContain('across 4 jobs')
    expect(brief.textContent).toContain('open on bills · 3 jobs')
    expect(brief.textContent).toContain('not yet billed · 1 job')
    expect(screen.getByText(/first notice we've sent them/)).toBeTruthy()
    // v2.4539: the chip and What this does share the title's line; the words open under it on a click.
    const titleLine = screen.getByRole('heading', { name: /Put Harborline Builders on notice/ }).parentElement!.parentElement!
    expect(titleLine.contains(screen.getByText(/first notice we've sent them/))).toBe(true)
    const what = screen.getByRole('button', { name: /What this does/ })
    expect(titleLine.contains(what)).toBe(true)
    expect(what.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText(/One § 53.056 notice per job naming every unnoticed month/)).toBeNull()
    fireEvent.click(what)
    expect(what.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText(/One § 53.056 notice per job naming every unnoticed month/)).toBeTruthy()
    fireEvent.click(what)
    expect(screen.queryByText(/One § 53.056 notice per job naming every unnoticed month/)).toBeNull()
    // the step bar (v2.3665): four steps, each with its live status; owners still wants someone (1016 is missing)
    const bar = screen.getAllByTestId('gc-notice-stepbar-step')
    expect(bar.map((b) => b.textContent?.replace(/^[✓\d]/, ''))).toEqual([
      expect.stringMatching(/^Owners3 of 4 on file/),
      expect.stringMatching(/^Claims2 notices · /),
      'Cover letterincluded',
      'DecisionGC is not paying its subs · 4 changes',
      expect.stringMatching(/^The grid0 of \d owners answered$/),
    ])
    expect(bar[0]!.dataset.tone).toBe('attention')
    expect(bar[0]!.getAttribute('aria-current')).toBe('step')
    expect(screen.getByTestId('gc-notice-owners-pill').textContent).toBe('3 of 4 on file')
    expect(screen.getByRole('region', { name: 'Step 2 · What each notice claims' })).toBeTruthy()
    // The grid (v2.3767): one row per job, the answers still owed shown as no call yet.
    expect(screen.getByRole('region', { name: 'Step 5 · The grid' })).toBeTruthy()
    expect(screen.getAllByTestId('gc-notice-grid-row').length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('gc-notice-grid-row')[0]!.textContent).toContain('no call yet')
    // Step 1 opens by itself while an owner is wanted, the rows that want someone first; the public owner is excluded; the roll answers 1016
    const rows = screen.getAllByTestId('gc-notice-owner-row')
    expect(rows).toHaveLength(4)
    expect(rows.map((r) => r.dataset.ownerState).lastIndexOf('on_file')).toBe(3)
    expect(rows[0]!.dataset.ownerState).not.toBe('on_file')
    expect(screen.getByText(/public owner — bond claim, not a lien/)).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/Harbor Ridge Homes Lp/)).toBeTruthy())
    expect(screen.getByRole('button', { name: /Use all found · 1/ })).toBeTruthy()
    // Step 2: 994's May window is closed and named as information; 1031 claims its contract balance
    // — a closed month is a quiet column with its date in the tooltip; the windows still open carry the color; the table totals
    expect(screen.getByTitle(/^May · was due Jul 15 · window closed/).textContent).toContain('May')
    expect(screen.getAllByTestId('gc-notice-open-month').length).toBeGreaterThan(0)
    expect(screen.getByText(/claims the job's whole unpaid balance and names every month/)).toBeTruthy()
    expect(screen.getByTestId('gc-notice-claim-total').textContent).toContain('3 notices')
    expect(screen.getByText('unbilled · contract balance')).toBeTruthy()
    expect(screen.getAllByTestId('gc-notice-claim-row')).toHaveLength(3)
    // Step 3: the letter, seeded for the GC, with its fills and the attorney note
    const letter = screen.getByLabelText(/^Cover letter — /) as HTMLTextAreaElement
    expect(letter.value).toContain('working under Harborline Builders')
    expect(letter.value).toContain('{{months}}')
    expect(screen.getByText(/Counsel's wording/)).toBeTruthy()
    // Step 4: the reason and the ticks
    expect(screen.getByText('GC is not paying its subs')).toBeTruthy()
    expect(screen.getByText(/Starts the moment this run is recorded/)).toBeTruthy()
    // — each tick is a named change with its before and after
    expect(screen.getAllByTestId('gc-notice-change').map((c) => c.textContent)).toEqual([
      expect.stringContaining('Send future notices without askingStanding rule: ask each time → send without asking'),
      expect.stringContaining('Wind the account down'),
      expect.stringContaining('Open a Legal desk matter with all 4 jobs'),
      // v2.3826: the run's jobs have owners other than the GC — the fourth tick shows each owner their property's bills.
      expect.stringContaining("Show each owner their property's bills"),
    ])
    // the footer: 2 ready (994, 1031), 1 waits on the roll, 1 public
    expect(screen.getByText(/2 ready now · 1 more the moment Use all found is pressed · 1 left out \(public owner\)/)).toBeTruthy()
    // the spoken-word door is the secondary button beside it (the leader may use it too)
    expect(screen.getByTestId('gc-notice-approve-all').textContent).toContain('Sign and approve all 2 and send the run')
    expect(screen.queryByRole('button', { name: /Send all .* to the leader/ })).toBeNull()
    // the fill is a literal that holds in dark mode (v2.3664), and the overlay ends above the Dispatch / Job mode footer
    expect(screen.getByTestId('gc-notice-approve-all').style.background).toBe('rgb(22, 101, 52)')
    expect(screen.getByRole('dialog', { name: 'Put a GC on notice' }).style.bottom).toBe('var(--app-bottom-chrome, 0px)')
    // and leaves room for an iPhone's status bar at the top (v2.4397)
    expect(screen.getByRole('dialog', { name: 'Put a GC on notice' }).style.paddingTop).toBe('var(--app-top-chrome, 0px)')
    // Use on the roll's row writes the property and re-reads
    fireEvent.click(screen.getByTestId('gc-notice-use'))
    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1))
    expect(refetch).toHaveBeenCalled()
  })

  it('Approve all can be undone from the run window: it asks first, names what goes back and what stays, then takes it back (v2.4541)', async () => {
    hookState.data = data()
    const view = renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="master_technician" />)
    await settle()
    // No run has been started in this sitting: nothing to undo.
    expect(screen.queryByTestId('run-undo')).toBeNull()
    fireEvent.click(screen.getByTestId('gc-notice-approve-all'))
    // The click approved the two ready notices and, with its ticks, moved the standing rule.
    await waitFor(() => expect(io.approved).toEqual(['item-1', 'item-2']))
    expect(io.policies).toEqual([expect.objectContaining({ policy: 'send' })])
    // The re-read lands (the hook is a stub here, so the test hands it the new read), and the run window opens with the offer under its title.
    hookState.data = data()
    view.rerender(<GcOnNoticeModal {...baseProps} authRole="master_technician" />)
    const strip = await screen.findByTestId('run-undo')
    // The window is open on the packet to print, under the press's own name (v2.7448; Send the run until then).
    expect(screen.getByRole('dialog', { name: 'Print and mail' })).toBeTruthy()
    expect(strip.textContent).toContain('You just approved these 2 notices for Harborline Builders. Pressed it by mistake?')
    fireEvent.click(within(strip).getByRole('button', { name: 'Undo the approval…' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Undo the approval for Harborline Builders?' })
    expect(ask.textContent).toContain('2 notices go back to drafts. Nothing is mailed or recorded.')
    expect(ask.textContent).toContain('The standing rule goes back to Ask each time.')
    expect(ask.textContent).toContain('The bills this run showed to owners are hidden from them again.')
    expect(ask.textContent).toContain('This stays:')
    expect(ask.textContent).toContain('The Legal desk matter. Close it on the Legal desk if you do not want it.')
    // Keep the run is the safe answer, and it changes nothing.
    expect(document.activeElement).toBe(within(ask).getByRole('button', { name: 'Keep the run' }))
    fireEvent.click(within(ask).getByRole('button', { name: 'Keep the run' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(io.undone).toEqual([])
    expect(screen.getByTestId('run-undo')).toBeTruthy()
    // Undo: the notices go back, the rule goes back, the owners' bills are hidden again, the run window closes.
    fireEvent.click(within(screen.getByTestId('run-undo')).getByRole('button', { name: 'Undo the approval…' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Undo the approval' }))
    await waitFor(() => expect(io.undone).toEqual([{ ids: ['item-1', 'item-2'], userId: 'u1' }]))
    await waitFor(() => expect(screen.queryByTestId('run-undo')).toBeNull())
    expect(io.policies.map((p) => p.policy)).toEqual(['send', 'ask'])
    expect(io.policies[1]!.note).toBe('Undone: the run was approved by mistake')
    expect(io.unshared).toEqual([{ jobIds: ['j994'], invoiceIds: ['inv-9'], on: true }])
    expect(screen.queryByRole('dialog', { name: 'Print and mail' })).toBeNull()
  })

  it('printing the packet from this window\u2019s run stamps the notices printed, as the Lien desk\u2019s run does (v2.4558)', async () => {
    const base = data()
    // One notice already approved and waiting in the run.
    // Signed (v2.5086): an unsigned notice is held and never prints.
    const approved = { id: 'it-994', job_id: 'j994', kind: 'notice_53_056', status: 'approved', months: ['2026-08'], fields: {}, cover_note: false, printed_at: null, signed_at: '2026-10-09T19:14:00Z', signer_printed_name: 'Robert Douglas', signer_signature_mode: 'type' } as never
    const queue = buildLienDeskQueue(base.rows, [approved], { harborline: 'ask' }, TODAY)
    // The owner has a mailing address, so both envelopes go out (v2.4971: an envelope with none is held, and a half-printed notice is never stamped).
    hookState.data = { ...base, desk: { ...base.desk, queue, items: [approved], ownerByJob: { j994: { owner_mode: 'building_owner', owner_name: 'D. & A. Miller', company_name: '', mailing_address: '212 Kettle Dr, Buda, TX 78610', owner_email: '' } }, gcsById: { harborline: base.gc! } } }
    const j = hookState.data.desk.jobsById.j994!
    const o = hookState.data.desk.ownerByJob.j994!
    hookState.data.desk.addressesById['addr-kettle'] = { id: 'addr-kettle', parcel_id: 'P1', address: j.job_address } as never
    j.ownerReview = { ready: true, complete: true, stale_paper: false, confirmed_at: TODAY, changed_at: null, snapshot: {
      property: 'addr-kettle', site: j.job_address, job: j.job_address, parcel: 'P1', source: null, county: null, legal: null,
      override: true, mode: o.owner_mode, name: o.owner_name, company: o.company_name, mailing: o.mailing_address, link_revision: null, property_revision: null } }
    refetch.mockClear()
    const onChanged = vi.fn()
    renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="assistant" onChanged={onChanged} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Open the run · 1/ }))
    // The run's one press (v2.7477): Print 1 notice.
    fireEvent.click(await screen.findByRole('button', { name: 'Print 1 notice' }))
    await waitFor(() => expect(io.printed).toEqual([{ ids: ['it-994'], userId: 'u1' }]))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(refetch).toHaveBeenCalled()
  })

  it('the leader\u2019s window opens on what the office sent him, and Approve all saves that, not the defaults (v2.4571)', async () => {
    const base = data()
    // The office edited the letter and the reason, then pressed Send all to the leader: the draft waits with both.
    const waiting = {
      id: 'it-994', job_id: 'j994', kind: 'notice_53_056', status: 'awaiting_approval', months: ['2026-08'], cover_note: true, printed_at: null,
      fields: { notice: { claimAmount: '18750.00' }, gcEmail: 'ap@harborline.test', batchReason: 'Payment promise broken twice — Dana promised Friday twice', coverLetter: 'THE OFFICE\u2019S OWN LETTER' },
    } as never
    const folded = buildGcOnNotice(base.rows, [waiting], (id) => (({ j994: 'on_file', j1016: 'missing', j1002: 'public', j1031: 'on_file' }) as OwnerStates)[id as keyof OwnerStates], TODAY)
    hookState.data = { ...base, jobs: folded.jobs, summary: folded.summary, desk: { ...base.desk, items: [waiting] } }
    renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="master_technician" />)
    await settle()
    expect((screen.getByLabelText('Reason note') as HTMLInputElement).value).toBe('Dana promised Friday twice')
    expect((screen.getByRole('radio', { name: 'Payment promise broken twice' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByTestId('gc-notice-approve-all'))
    await waitFor(() => expect(io.drafts.length).toBeGreaterThan(0))
    const saved = io.drafts.find((d) => d.jobId === 'j994')!
    expect(saved.itemId).toBe('it-994')
    expect(saved.fields.coverLetter).toBe('THE OFFICE\u2019S OWN LETTER')
    expect(saved.fields.batchReason).toBe('Payment promise broken twice — Dana promised Friday twice')
    expect(saved.coverNote).toBe(true)
  })

  it('folds Step 1 to one line once every owner is on the job, and says the unknown property kind once', async () => {
    hookState.data = data({ j994: 'on_file', j1016: 'on_file', j1002: 'on_file', j1031: 'on_file' })
    renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="master_technician" />)
    await settle()
    const bar = screen.getAllByTestId('gc-notice-stepbar-step')
    expect(bar[0]!.dataset.tone).toBe('done')
    expect(bar[0]!.textContent).toBe('✓Owners4 of 4 on file')
    expect(screen.getByText('Every job has an owner of record on the job. Nothing to do here.')).toBeTruthy()
    expect(screen.queryAllByTestId('gc-notice-owner-row')).toHaveLength(0)
    expect(screen.queryByTestId('gc-notice-use-all')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Show the 4 owners/ }))
    expect(screen.getAllByTestId('gc-notice-owner-row')).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: /Hide the owners/ }))
    expect(screen.queryAllByTestId('gc-notice-owner-row')).toHaveLength(0)
    // 994 is residential; the other three have no kind — one sentence, and the answer is asked on the row (v2.3667)
    expect(screen.getByTestId('gc-notice-kind-callout').textContent).toContain("Property kind isn't set on 3 of these 4 jobs.")
    const rows = screen.getAllByTestId('gc-notice-claim-row')
    const rowOf = (n: string) => rows.find((r) => r.textContent?.startsWith(n))!
    // — answered: the word and a way back in
    expect(rowOf('994').textContent).toContain('residential · change')
    // — 1016 and 1031 sit at one saved property: a switch each, and each says so
    expect(screen.getAllByTestId('property-kind-switch')).toHaveLength(2)
    expect(rowOf('1016').textContent).toContain('same property as 1031')
    expect(rowOf('1031').textContent).toContain('same property as 1016')
    // — 1002 has no saved property to keep the answer on: Edit Job's Property record row links one
    expect(within(rowOf('1002')).getByRole('button', { name: 'link a property ›' })).toBeTruthy()
    fireEvent.click(within(rowOf('1016')).getByRole('button', { name: 'Commercial' }))
    await waitFor(() => expect(savePropertyKindMock).toHaveBeenCalledWith('addr-ridge', 'non_residential'))
    expect(refetch).toHaveBeenCalled()
    // change re-opens the switch with the answer pressed
    fireEvent.click(within(rowOf('994')).getByRole('button', { name: 'change' }))
    expect(within(rowOf('994')).getByRole('button', { name: 'Residential' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('gc-notice-claim-total').textContent).toContain('4 notices')
  })

  it('reads a notice before approving it: a month, a row or Preview all open the job’s notice over the window; ‹ › walk the run; Esc closes only the preview (v2.3668)', async () => {
    hookState.data = data({ j994: 'on_file', j1016: 'on_file', j1002: 'public', j1031: 'on_file' })
    const onClose = vi.fn()
    renderWithProviders(<GcOnNoticeModal {...baseProps} onClose={onClose} authRole="master_technician" />)
    await settle()
    // a notice per job with months and a private owner: 994, 1016, 1031 — the city's fire station has none
    expect(screen.getByTestId('gc-notice-preview-all').textContent).toBe('Preview all 3 ›')
    expect(screen.queryByTestId('gc-notice-preview')).toBeNull()
    // — a month opens its job's notice, and the month is ringed in the side list
    const rows = screen.getAllByTestId('gc-notice-claim-row')
    fireEvent.click(within(rows.find((r) => r.textContent?.startsWith('994'))!).getByTestId('gc-notice-open-month'))
    const preview = screen.getByTestId('gc-notice-preview')
    expect(within(preview).getByRole('heading', { name: '994 · Miller residence' })).toBeTruthy()
    // 994 claims its whole $18,750 — the closed May named as information — so it leads the run (owner, 2026-09-25)
    expect(screen.getByTestId('gc-notice-preview-count').textContent).toBe('1 of 3')
    expect(screen.getByTestId('gc-notice-preview-claim').textContent).toBe('$18,750')
    expect(preview.textContent).not.toContain('A further')
    expect(screen.getByTestId('gc-notice-preview-to').textContent).toContain('D. & A. Miller')
    // one notice names both of 994's months — the closed May and the open August, which was the one clicked
    expect(screen.getAllByTestId('gc-notice-preview-month').map((m) => `${m.dataset.on}:${m.textContent}`)).toEqual(['no:Maywindow closed', expect.stringMatching(/^yes:Augby Oct 15/)])
    // the owner's copy: the letter filled for this job, then the form
    expect(screen.getAllByTestId('gc-notice-preview-page-label').map((l) => l.textContent)).toEqual(['Page 1 of 2 · cover letter', 'Page 2 of 2 · the notice'])
    expect(preview.textContent).toContain('To the owner of 212 Kettle Dr, Buda, TX')
    expect(preview.textContent).not.toContain('{{')
    expect(preview.textContent).toContain('Notice of Claim for Unpaid Labor or Materials')
    // the GC's copy is the form alone
    fireEvent.click(within(preview).getByRole('button', { name: "GC's copy" }))
    expect(screen.getAllByTestId('gc-notice-preview-page-label').map((l) => l.textContent)).toEqual(['Page 1 of 1 · the notice'])
    expect(screen.getByTestId('gc-notice-preview-to').textContent).toContain('Harborline Builders')
    // ‹ › walk the run without closing; it stops at the ends
    expect((within(preview).getByRole('button', { name: 'Previous notice' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(preview).getByRole('button', { name: 'Next notice' }))
    expect(screen.getByTestId('gc-notice-preview-count').textContent).toBe('2 of 3')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByTestId('gc-notice-preview-count').textContent).toBe('3 of 3')
    expect((within(preview).getByRole('button', { name: 'Next notice' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByTestId('gc-notice-preview-count').textContent).toBe('2 of 3')
    // Esc closes the preview and never the window under it
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('gc-notice-preview')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Put a GC on notice' })).toBeTruthy()
    // — the row and its Preview door open it too; the row's own controls keep their clicks
    fireEvent.click(within(rows.find((r) => r.textContent?.startsWith('1031'))!).getByTestId('gc-notice-preview-row'))
    expect(within(screen.getByTestId('gc-notice-preview')).getByRole('heading', { name: '1031 · Lot 14 Harbor Ridge' })).toBeTruthy()
    // clicking the backdrop closes the preview only
    fireEvent.click(screen.getByTestId('gc-notice-preview'))
    expect(screen.queryByTestId('gc-notice-preview')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(within(rows.find((r) => r.textContent?.startsWith('1016'))!).getByRole('button', { name: 'Residential' }))
    expect(screen.queryByTestId('gc-notice-preview')).toBeNull()
    // untick the letter in Step 3 and the owner's copy is the form alone (v2.3828: no standard note) — the preview is the window's live state
    fireEvent.click(screen.getByLabelText(/Include the cover letter/))
    fireEvent.click(screen.getByTestId('gc-notice-preview-all'))
    expect(screen.getAllByTestId('gc-notice-preview-page-label')[0]!.textContent).toBe('Page 1 of 1 · the notice')
    expect(screen.getByTestId('gc-notice-preview').textContent).not.toContain('To the owner of')
  })

  it('the office sees Send all to the leader and the spoken-word door, not Approve all; an empty GC reads calm', async () => {
    hookState.data = data()
    renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="assistant" />)
    await settle()
    expect(screen.getByRole('button', { name: /Send all 2 to the leader/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /The leader said to send them/ })).toBeTruthy()
    expect(screen.queryByTestId('gc-notice-approve-all')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /The leader said to send them/ }))
    expect(screen.getByLabelText('Who said it and when')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Record it and send all 2/ })).toBeTruthy()
    cleanup()
    hookState.data = { ...data(), jobs: [], summary: { ...data().summary, jobs: 0 } }
    renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="assistant" />)
    await settle()
    // Empty is the good state (#184): nothing to send, and why.
    expect((document.querySelector('[data-empty-state]') as HTMLElement).textContent).toBe('Nothing to send. No job with unpaid work names Harborline Builders as its GC.')
  })

  it('the title-bar toggle fills the screen and remembers it; a second press restores the window (v2.4065)', async () => {
    window.localStorage.removeItem('modal_full_screen_gc-on-notice')
    renderWithProviders(<GcOnNoticeModal {...baseProps} authRole="master_technician" />)
    const panel = document.querySelector('[data-gc-on-notice-panel]') as HTMLElement
    expect(panel.style.borderRadius).toBe('10px')
    const toggle = await screen.findByRole('button', { name: 'Full screen' })
    fireEvent.click(toggle)
    expect(panel.style.borderRadius).toBe('0')
    expect(screen.getByRole('button', { name: 'Back to a window' }).getAttribute('aria-pressed')).toBe('true')
    expect(window.localStorage.getItem('modal_full_screen_gc-on-notice')).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: 'Back to a window' }))
    expect(panel.style.borderRadius).toBe('10px')
    expect(window.localStorage.getItem('modal_full_screen_gc-on-notice')).toBeNull()
    await settle()
  })
})
