// @vitest-environment jsdom
/**
 * The job's change orders on the Job window's Bill tab (punch list #491, PR 4), on the form itself: the money
 * line sits above the lines and reads the form's own total as Now, the card sits under them, and the read is
 * asked for the job and the bid it came from only once the Bill region shows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { JobChangeOrderReadRow } from '../../lib/changeOrders/jobChangeOrders'
import type { ChangeOrderBilling } from '../../lib/changeOrders/changeOrderBilling'

const db = vi.hoisted(() => ({ job: null as unknown }))
const { loadJobChangeOrders } = vi.hoisted(() => ({ loadJobChangeOrders: vi.fn() }))

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/fetchJobWithDetailsById', () => ({ fetchJobWithDetailsById: async () => db.job }))
vi.mock('../../lib/changeOrders/jobChangeOrdersIo', () => ({ loadJobChangeOrders }))
const { loadChangeOrderBilling } = vi.hoisted(() => ({ loadChangeOrderBilling: vi.fn() }))
vi.mock('../../lib/changeOrders/changeOrderBillingIo', async () => {
  const actual = await vi.importActual<typeof import('../../lib/changeOrders/changeOrderBillingIo')>('../../lib/changeOrders/changeOrderBillingIo')
  return { ...actual, loadChangeOrderBilling }
})
const { readGcDeskChangeOrders } = vi.hoisted(() => ({ readGcDeskChangeOrders: vi.fn() }))
vi.mock('../../lib/changeOrders/gcDeskChangeOrdersIo', () => ({ readGcDeskChangeOrders }))

import { makeInvoice, makeJob, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import JobFormModal from './JobFormModal'

const line = (id: string, name: string, price: number, seq: number, invoiceId: string | null = null) => ({
  id,
  job_id: 'job-ch',
  name,
  count: 1,
  line_unit_price: price,
  line_description: null,
  invoice_id: invoiceId,
  sequence_order: seq,
  line_kind: 'work',
  stage_kind: 'any',
  shared_with_gc: false,
})

function row(over: Partial<JobChangeOrderReadRow>): JobChangeOrderReadRow {
  return {
    id: 'co',
    estimate_number: 300,
    title: 'Change order',
    status: 'draft',
    total_cents: 0,
    created_at: '2026-11-10T16:00:00Z',
    sent_at: null,
    acceptor_consented_at: null,
    acceptor_printed_name: null,
    customer_email: null,
    job_ledger_id: null,
    contract_job_id: null,
    bid_id: 'bid-ch',
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const ROWS = [
  row({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, acceptor_consented_at: '2026-11-12T15:00:00Z', job_ledger_id: 'job-ch', contract_job_id: 'job-ch', change_order_fields: { description_of_change: 'Add floor drains, mech room' } }),
  row({ id: 'c', estimate_number: 318, status: 'sent', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z', sent_at: '2026-12-01T17:00:00Z', change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing' } }),
]

/** Cedar Hollow Bldg C: 184,500 of contract lines and 6,240 a change order added. */
function cedarHollow(over: Record<string, unknown> = {}) {
  return makeJob({
    id: 'job-ch',
    hcp_number: '2231',
    job_name: 'Cedar Hollow Bldg C',
    status: 'working',
    bid_id: 'bid-ch',
    revenue: 190_740,
    fixtures: [line('f-rough', 'Rough-in, 24 units', 117_600, 0), line('f-trim', 'Top-out and trim, 24 units', 66_900, 1), line('f-drain', 'Floor drains, mech room', 6_240, 2)],
    invoices: [],
    ...over,
  })
}

async function open(region: 'edit' | 'bill', job: unknown = cedarHollow()) {
  db.job = job
  renderWithProviders(
    <JobFormModal mode="edit" editJobId="job-ch" initialJob={null} billingCustomerHighlightInitial={false} fixturesSectionHighlightInitial={false} jobPicturesLinkHighlightInitial={false} alsoOpenCreateCustomerModal={false} onClose={() => {}} onSaved={() => {}} embeddedRegion={region} />,
  )
  await settle()
  await screen.findByDisplayValue('Rough-in, 24 units')
}

/** The owner's change order on the GC project that bills Cedar Hollow, as the GC desk holds it. */
const GC_DESK = {
  projects: [{ id: 'p-ch', billing_job_id: 'job-ch' }],
  rows: [{ id: 'g1', project_id: 'p-ch', number: 2, description: 'Owner adds a dog wash station', status: 'signed', sent_on: '2026-11-20', answered_on: '2026-11-24', days: 6, price: 18400 }],
  error: null,
}

describe('the job’s change orders on the Bill tab (punch list #491, PR 4)', () => {
  beforeEach(() => {
    readGcDeskChangeOrders.mockResolvedValue({ projects: [], rows: [], error: null })
    // A successful read without linked billing lines.
    loadChangeOrderBilling.mockResolvedValue({})
  })
  afterEach(() => {
    cleanup()
    loadJobChangeOrders.mockReset()
    readGcDeskChangeOrders.mockReset()
    loadChangeOrderBilling.mockReset()
  })

  it('draws the money line above the lines with the form’s total as Now, and the card under them', async () => {
    loadJobChangeOrders.mockResolvedValue(ROWS)
    await open('bill')
    const money = await screen.findByTestId('job-co-money')
    expect(loadJobChangeOrders).toHaveBeenCalledWith({ id: 'job-ch', bidId: 'bid-ch' })
    const text = money.textContent ?? ''
    expect(text).toContain('Contract$184,500.00')
    expect(text).toContain('Change orders on the job (1)+$6,240.00')
    expect(text).toContain('Now$190,740.00')
    expect(text).toContain('Waiting on the customer (1)+$11,875.00')
    const card = screen.getByTestId('job-co-card')
    expect(card.textContent).toContain('Change orders on this job')
    expect(card.textContent).toContain('Reroute 4-inch main at the footing')
    // Above the lines, then under them.
    const lines = screen.getByDisplayValue('Rough-in, 24 units')
    expect(money.compareDocumentPosition(lines) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(lines.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not read the change orders while the window is on another tab', async () => {
    loadJobChangeOrders.mockResolvedValue(ROWS)
    await open('edit')
    await waitFor(() => expect(screen.queryByTestId('job-co-reading')).toBeNull())
    expect(loadJobChangeOrders).not.toHaveBeenCalled()
    expect(readGcDeskChangeOrders).not.toHaveBeenCalled()
    expect(screen.queryByTestId('job-co-money')).toBeNull()
  })

  it('draws the GC desk’s change orders under the job’s own card, read only, and out of the job’s price (PR 6b)', async () => {
    loadJobChangeOrders.mockResolvedValue(ROWS)
    readGcDeskChangeOrders.mockResolvedValue(GC_DESK)
    await open('bill')
    const group = await screen.findByTestId('co-gc-desk')
    expect(readGcDeskChangeOrders).toHaveBeenCalledWith(['job-ch'], true)
    expect(group.textContent).toContain('From the GC desk')
    expect(group.textContent).toContain('Owner adds a dog wash station')
    const card = screen.getByTestId('job-co-card')
    expect(card.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Another contract with another party: the job's price does not move.
    expect(screen.getByTestId('job-co-money').textContent).toContain('Now$190,740.00')
  })

  it('draws no GC desk group on a job no GC project bills', async () => {
    loadJobChangeOrders.mockResolvedValue(ROWS)
    await open('bill')
    await screen.findByTestId('job-co-card')
    expect(readGcDeskChangeOrders).toHaveBeenCalledWith(['job-ch'], true)
    expect(screen.queryByTestId('co-gc-desk')).toBeNull()
  })
})

describe('Billed and Bill it on the job window (punch list #511)', () => {
  const OPEN: ChangeOrderBilling = { kind: 'open', lineCount: 1, openLineIds: ['f-drain'] }
  const BILLED: ChangeOrderBilling = { kind: 'billed', lineCount: 1, bills: [{ id: 'inv-2', name: 'bill 2', draft: false, paid: false }], paid: false }
  const ticked = (card: HTMLElement): string[] => (within(card).getAllByRole('checkbox') as HTMLInputElement[]).filter((c) => c.checked).map((c) => c.getAttribute('aria-label') ?? '')

  beforeEach(() => {
    readGcDeskChangeOrders.mockResolvedValue({ projects: [], rows: [], error: null })
    loadJobChangeOrders.mockResolvedValue(ROWS)
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    loadJobChangeOrders.mockReset()
    readGcDeskChangeOrders.mockReset()
    loadChangeOrderBilling.mockReset()
  })

  it('withholds the unbilled amount and leaves the order visible until the billing retry succeeds', async () => {
    loadChangeOrderBilling.mockResolvedValueOnce(null).mockResolvedValue({ a: OPEN })
    await open('bill')
    const card = await screen.findByTestId('job-co-card')
    const money = screen.getByTestId('job-co-money')
    expect(money.textContent).toContain('Billing unavailable')
    expect(money.querySelector('[data-line="not_billed"]')).toBeNull()
    expect(within(card).getByTestId('co-row-a')).toBeTruthy()
    expect(within(card).queryByRole('button', { name: /Done/ })).toBeNull()
    fireEvent.click(within(card).getByRole('button', { name: 'Retry billing' }))
    expect(await within(card).findByRole('button', { name: 'Bill it' })).toBeTruthy()
    expect(money.textContent).toContain('On the job, not billed yet (1)+$6,240.00')
    expect(money.textContent).not.toContain('Billing unavailable')
  })

  it('asks for the bills of the change orders on this job alone, and says not billed yet with the amber line', async () => {
    loadChangeOrderBilling.mockResolvedValue({ a: OPEN })
    await open('bill')
    const card = await screen.findByTestId('job-co-card')
    // Row c is sent and on no job: its lines are not asked for.
    expect(loadChangeOrderBilling).toHaveBeenCalledWith(['a'])
    const rowA = within(card).getByTestId('co-row-a')
    expect(rowA.textContent).toContain('not billed yet')
    expect(within(rowA).getByRole('button', { name: 'Bill it' })).toBeTruthy()
    expect(screen.getByTestId('job-co-money').textContent).toContain('On the job, not billed yet (1)+$6,240.00')
  })

  it('Bill it ticks the change order’s line on the tab the person is on, and Bill the 1 picked names its dollars', async () => {
    loadChangeOrderBilling.mockResolvedValue({ a: OPEN })
    await open('bill')
    const money = await screen.findByTestId('money-card')
    expect(ticked(money)).toEqual([])
    fireEvent.click(within(await screen.findByTestId('co-row-a')).getByRole('button', { name: 'Bill it' }))
    await waitFor(() => expect(ticked(money)).toEqual(['Pick ◆ Floor drains, mech room for a bill']))
    expect(within(money).getByTestId('bill-picked').textContent).toContain('Bill the 1 picked')
    expect(within(money).getByTestId('bill-picked').textContent).toContain('6,240')
    // The window is still up, on its Bill tab.
    expect(screen.getByDisplayValue('Rough-in, 24 units')).toBeTruthy()
  })

  it('a second Bill it adds its line to the ticks already there, and a line ticked by hand stays ticked (v2.9663)', async () => {
    // Two change orders on the job, each with one line on no bill.
    loadJobChangeOrders.mockResolvedValue([
      ...ROWS,
      row({ id: 'b', estimate_number: 305, status: 'customer_accepted', total_cents: 465000, created_at: '2026-11-20T16:00:00Z', acceptor_consented_at: '2026-11-22T15:00:00Z', job_ledger_id: 'job-ch', contract_job_id: 'job-ch', change_order_fields: { description_of_change: 'Add a wash station, level 1' } }),
    ])
    loadChangeOrderBilling.mockResolvedValue({ a: OPEN, b: { kind: 'open', lineCount: 1, openLineIds: ['f-wash'] } })
    const job = cedarHollow({
      revenue: 195_390,
      fixtures: [line('f-rough', 'Rough-in, 24 units', 117_600, 0), line('f-trim', 'Top-out and trim, 24 units', 66_900, 1), line('f-drain', 'Floor drains, mech room', 6_240, 2), line('f-wash', 'Wash station, level 1', 4_650, 3)],
    })
    await open('bill', job)
    const money = await screen.findByTestId('money-card')
    const names = () => ticked(money).map((label) => ['Rough-in', 'Top-out', 'Floor drains', 'Wash station'].find((n) => label.includes(n)) ?? label)
    const billIt = async (id: string) => fireEvent.click(within(await screen.findByTestId(`co-row-${id}`)).getByRole('button', { name: 'Bill it' }))
    await billIt('a')
    await waitFor(() => expect(names()).toEqual(['Floor drains']))
    // The second change order's press keeps the first's line ticked: one bill for both, in two presses.
    await billIt('b')
    await waitFor(() => expect(names()).toEqual(['Floor drains', 'Wash station']))
    expect(within(money).getByTestId('bill-picked').textContent).toContain('Bill the 2 picked')
    expect(within(money).getByTestId('bill-picked').textContent).toContain('10,890')
    // A second press on the same row changes nothing.
    await billIt('b')
    await settle()
    expect(names()).toEqual(['Floor drains', 'Wash station'])
    // A line ticked by hand stays ticked through a Bill it.
    fireEvent.click(within(money).getByRole('checkbox', { name: /Rough-in, 24 units/ }))
    await waitFor(() => expect(names()).toEqual(['Rough-in', 'Floor drains', 'Wash station']))
    await billIt('a')
    await settle()
    expect(names()).toEqual(['Rough-in', 'Floor drains', 'Wash station'])
    expect(within(money).getByTestId('bill-picked').textContent).toContain('Bill the 3 picked')
    expect(screen.queryByText(/None of its lines can be ticked/)).toBeNull()
  })

  it('a line that came from a change order wears its number, on the money card and under its words', async () => {
    loadChangeOrderBilling.mockResolvedValue({ a: OPEN })
    const job = cedarHollow({
      fixtures: [line('f-rough', 'Rough-in, 24 units', 117_600, 0), line('f-trim', 'Top-out and trim, 24 units', 66_900, 1), { ...line('f-drain', 'Floor drains, mech room', 6_240, 2), source_estimate_id: 'a' }],
    })
    await open('bill', job)
    // Row a is change order 1 on its contract: the one line it put on the job says so, and no other line does.
    const tag = await screen.findByTestId('money-line-co-f-drain')
    expect(tag.textContent).toBe('CO 1')
    expect(tag.getAttribute('title')).toContain('This line came from change order 1')
    expect(screen.queryByTestId('money-line-co-f-rough')).toBeNull()
    const doors = screen.getAllByTestId('line-change-order-door')
    expect(doors.map((d) => d.textContent)).toEqual(['CO 1 ›'])
  })

  it('Bill it on lines the tab cannot tick says why and reads the card again', async () => {
    // The card read the line as on no bill, and the tab has it on a bill already.
    loadChangeOrderBilling.mockResolvedValue({ a: OPEN })
    const job = cedarHollow({
      fixtures: [line('f-rough', 'Rough-in, 24 units', 117_600, 0), line('f-trim', 'Top-out and trim, 24 units', 66_900, 1), line('f-drain', 'Floor drains, mech room', 6_240, 2, 'inv-2')],
      invoices: [makeInvoice({ id: 'inv-2', job_id: 'job-ch', amount: 6_240, status: 'billed', sequence_order: 1, billed_at: '2026-12-01T15:00:00Z' })],
    })
    await open('bill', job)
    const money = await screen.findByTestId('money-card')
    const before = loadJobChangeOrders.mock.calls.length
    fireEvent.click(within(await screen.findByTestId('co-row-a')).getByRole('button', { name: 'Bill it' }))
    expect(await screen.findByText(/None of its lines can be ticked/)).toBeTruthy()
    expect(ticked(money)).toEqual([])
    await waitFor(() => expect(loadJobChangeOrders.mock.calls.length).toBeGreaterThan(before))
  })

  it('a billed row’s door goes to its bill in the list below and lights it, with the window still up', async () => {
    loadChangeOrderBilling.mockResolvedValue({ a: BILLED })
    const job = cedarHollow({
      fixtures: [line('f-rough', 'Rough-in, 24 units', 117_600, 0), line('f-trim', 'Top-out and trim, 24 units', 66_900, 1), line('f-drain', 'Floor drains, mech room', 6_240, 2, 'inv-2')],
      invoices: [
        makeInvoice({ id: 'inv-1', job_id: 'job-ch', amount: 1_000, status: 'billed', sequence_order: 0, billed_at: '2026-11-01T15:00:00Z' }),
        makeInvoice({ id: 'inv-2', job_id: 'job-ch', amount: 6_240, status: 'billed', sequence_order: 1, billed_at: '2026-12-01T15:00:00Z' }),
      ],
    })
    // The page here draws nothing with a height and cannot scroll: give it both, so the landing lands.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 10, width: 10, top: 0, left: 0, right: 10, bottom: 10, x: 0, y: 0, toJSON: () => ({}) })
    const scrolled: string[] = []
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.dataset.billId ?? '')
    }
    await open('bill', job)
    const card = await screen.findByTestId('job-co-card')
    fireEvent.click(within(card).getByRole('button', { name: /Done/ }))
    const rowA = within(card).getByTestId('co-row-a')
    expect(rowA.textContent).toContain('Billed')
    fireEvent.click(within(rowA).getByRole('button', { name: 'Open bill 2' }))
    await waitFor(() => expect(document.querySelector('[data-bill-id="inv-2"]')?.getAttribute('data-landed')).toBe('yes'))
    expect(scrolled).toEqual(['inv-2'])
    expect(document.querySelector('[data-bill-id="inv-1"]')?.getAttribute('data-landed')).toBeNull()
    expect(screen.getByDisplayValue('Rough-in, 24 units')).toBeTruthy()
  })
})
