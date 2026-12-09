// @vitest-environment jsdom
/**
 * Render smokes for a job's change orders in the job window (punch list #491, PR 4): the money line above
 * Specific Work, and the card under it with one next press a row, no second sum, a folded line on a job with
 * none, and a failed read that offers Retry.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { jobChangeOrders, newChangeOrderHref, type JobChangeOrderReadRow } from '../../lib/changeOrders/jobChangeOrders'
import type { ChangeOrderBilling } from '../../lib/changeOrders/changeOrderBilling'
import type { JobChangeOrdersRead } from '../../hooks/useJobChangeOrders'
import { JobChangeOrdersCard, JobChangeOrdersMoneyLine } from './JobChangeOrders'

const { postSendEstimate } = vi.hoisted(() => ({ postSendEstimate: vi.fn() }))
vi.mock('../../lib/estimates/sendEstimateIo', () => ({ postSendEstimate }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const NOW = new Date('2026-12-08T18:00:00Z')
const JOB = { id: 'job-1', bidId: 'bid-1' }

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
    bid_id: 'bid-1',
    field_write_up: null,
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const ROWS = [
  row({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, created_at: '2026-11-10T16:00:00Z', sent_at: '2026-11-10T17:00:00Z', acceptor_consented_at: '2026-11-12T15:00:00Z', job_ledger_id: 'job-1', change_order_fields: { description_of_change: 'Add floor drains, mech room' } }),
  row({ id: 'b', estimate_number: 309, status: 'declined', total_cents: 930000, created_at: '2026-11-14T16:00:00Z', sent_at: '2026-11-14T18:00:00Z', change_order_fields: { description_of_change: 'Upgrade to tankless heaters' } }),
  row({ id: 'c', estimate_number: 318, status: 'sent', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z', sent_at: '2026-12-01T17:00:00Z', customer_email: 'marla@example.com', change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing' } }),
  row({ id: 'd', estimate_number: 320, status: 'customer_accepted', total_cents: 465000, created_at: '2026-12-02T16:00:00Z', sent_at: '2026-12-02T17:00:00Z', acceptor_consented_at: '2026-12-04T15:00:00Z', bid_id: null, field_write_up: { started_at: '2026-12-02T15:00:00Z', job: { id: 'job-1' } }, change_order_fields: { description_of_change: "Lav faucets to the owner's pick" } }),
  row({ id: 'e', estimate_number: 322, status: 'draft', total_cents: -139000, created_at: '2026-12-06T16:00:00Z', change_order_fields: { description_of_change: 'Delete rooftop hose bibbs' } }),
]

function readOf(rows: JobChangeOrderReadRow[], over: Partial<JobChangeOrdersRead> = {}, billing: Record<string, ChangeOrderBilling> | null = null): JobChangeOrdersRead {
  return { result: jobChangeOrders({ job: JOB, rows, jobTotalCents: 19074000, billing, now: NOW }), reading: false, failure: null, reload: vi.fn(), ...over }
}

function renderCard(read: JobChangeOrdersRead, bidId: string | null = 'bid-1') {
  const onLeave = vi.fn()
  const onBill = vi.fn()
  renderWithProviders(<JobChangeOrdersCard read={read} bidId={bidId} onLeave={onLeave} onBill={onBill} />)
  return { onLeave, onBill }
}

describe('JobChangeOrdersMoneyLine', () => {
  afterEach(() => {
    cleanup()
  })

  it('draws the contract, the change orders on the job and Now, then what is signed and what waits', () => {
    renderWithProviders(<JobChangeOrdersMoneyLine money={readOf(ROWS).result!.money} />)
    const text = screen.getByTestId('job-co-money').textContent ?? ''
    expect(text).toContain('Contract$184,500.00')
    expect(text).toContain('Change orders on the job (1)+$6,240.00')
    expect(text).toContain('Now$190,740.00')
    expect(text).toContain('Signed, not on the job (1)+$4,650.00')
    expect(text).toContain('Waiting on the customer (1)+$11,875.00')
    // The cents are drawn smaller than the dollars.
    expect(screen.getByTestId('job-co-money').querySelectorAll('[data-cents]').length).toBe(5)
  })

  it('draws nothing on a job whose change orders are drafts and declined ones alone', () => {
    renderWithProviders(<JobChangeOrdersMoneyLine money={readOf([ROWS[1]!, ROWS[4]!]).result!.money} />)
    expect(screen.queryByTestId('job-co-money')).toBeNull()
  })

  it('draws nothing before the read is back', () => {
    renderWithProviders(<JobChangeOrdersMoneyLine money={null} />)
    expect(screen.queryByTestId('job-co-money')).toBeNull()
  })
})

describe('JobChangeOrdersCard', () => {
  afterEach(() => {
    cleanup()
    postSendEstimate.mockReset()
  })

  it('lists the rows found all three ways under what needs you first, and draws no second sum', () => {
    renderCard(readOf(ROWS))
    expect(screen.getByRole('heading', { name: /Change orders on this job/ }).textContent).toContain('5')
    expect(screen.queryByTestId('co-list-sum')).toBeNull()
    const text = screen.getByTestId('co-list').textContent ?? ''
    expect(text.indexOf('Needs you · 2')).toBeGreaterThan(-1)
    expect(text.indexOf('Needs you · 2')).toBeLessThan(text.indexOf('Waiting on the customer · 1'))
    expect(text.indexOf('Waiting on the customer · 1')).toBeLessThan(text.indexOf('Done · 2'))
    // The wizard's row, which names no bid, is on the list beside the bid's.
    expect(screen.getByTestId('co-row-d').textContent).toContain("Lav faucets to the owner's pick")
    expect(screen.getByTestId('co-row-d').textContent).toContain('+$4,650.00')
  })

  it('each press leaves the window for the change order, and a name opens it', () => {
    const { onLeave } = renderCard(readOf(ROWS))
    fireEvent.click(within(screen.getByTestId('co-row-e')).getByRole('button', { name: 'Finish and send' }))
    expect(onLeave).toHaveBeenLastCalledWith('/estimates/322')
    fireEvent.click(within(screen.getByTestId('co-row-d')).getByRole('button', { name: 'Put on job' }))
    expect(onLeave).toHaveBeenLastCalledWith('/estimates/320?createJob=1')
    fireEvent.click(within(screen.getByTestId('co-row-c')).getByRole('button', { name: /CO 3/ }))
    expect(onLeave).toHaveBeenLastCalledWith('/estimates/318')
    fireEvent.click(screen.getByRole('button', { name: '+ New change order' }))
    expect(onLeave).toHaveBeenLastCalledWith('/bids?tab=change-order&bidId=bid-1')
  })

  it('Remind asks first, sends the stored letter again and reads the list again', async () => {
    postSendEstimate.mockResolvedValue({ kind: 'reply', httpOk: true, json: { ok: true, emailed: true, sent_to: 'marla@example.com' } })
    const read = readOf(ROWS)
    const { onLeave } = renderCard(read)
    fireEvent.click(within(screen.getByTestId('co-row-c')).getByRole('button', { name: 'Remind' }))
    expect(postSendEstimate).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: 'Send the reminder' }))
    await waitFor(() => expect(postSendEstimate).toHaveBeenCalledWith({ estimateId: 'c', mode: 'remail' }))
    await waitFor(() => expect(read.reload).toHaveBeenCalledTimes(1))
    expect(onLeave).not.toHaveBeenCalled()
  })

  it('a declined row is folded under Done with no press', () => {
    renderCard(readOf(ROWS))
    fireEvent.click(screen.getByRole('button', { name: /Done · 2/ }))
    expect(within(screen.getByTestId('co-row-b')).queryByRole('button', { name: 'Write it again' })).toBeNull()
    expect(screen.getByTestId('co-row-a').textContent).toContain('On the job')
  })

  it('Escape in the status window closes that window alone, never the job window under it', () => {
    // The job window listens for Escape on the window, as JobFormModal does.
    const jobWindowHeard = vi.fn()
    window.addEventListener('keydown', jobWindowHeard)
    try {
      renderCard(readOf(ROWS))
      fireEvent.click(screen.getByRole('button', { name: 'Status of change order 3: Sent' }))
      expect(screen.getByTestId('co-status-window')).toBeTruthy()
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(screen.queryByTestId('co-status-window')).toBeNull()
      expect(jobWindowHeard).not.toHaveBeenCalled()
      // With the status window shut, the job window hears Escape again.
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(jobWindowHeard).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('keydown', jobWindowHeard)
    }
  })

  it('a job with none keeps one folded line that names where the first is written', () => {
    const { onLeave } = renderCard(readOf([]))
    expect(screen.queryByTestId('co-list')).toBeNull()
    const fold = screen.getByRole('button', { name: /Change orders on this job/ })
    expect(fold.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText(/No change orders yet/)).toBeNull()
    fireEvent.click(fold)
    expect(screen.getByTestId('job-co-empty').textContent).toContain("No change orders yet. Bids → Change Order writes one on this job's bid.")
    fireEvent.click(screen.getByRole('button', { name: 'Bids → Change Order' }))
    expect(onLeave).toHaveBeenLastCalledWith('/bids?tab=change-order&bidId=bid-1')
  })

  it('a job with none and no bid sends the person to Estimates', () => {
    const { onLeave } = renderCard({ ...readOf([]), result: jobChangeOrders({ job: { id: 'job-1', bidId: null }, rows: [], jobTotalCents: 0, now: NOW }) }, null)
    fireEvent.click(screen.getByRole('button', { name: /Change orders on this job/ }))
    expect(screen.getByTestId('job-co-empty').textContent).toContain('Estimates has New change order.')
    fireEvent.click(screen.getByRole('button', { name: 'Estimates' }))
    expect(onLeave).toHaveBeenLastCalledWith('/estimates')
    expect(newChangeOrderHref(null)).toBe('/estimates')
  })

  it('says it is reading, then says why a read failed and offers Retry', () => {
    renderCard({ result: null, reading: true, failure: null, reload: vi.fn() })
    expect(screen.getByTestId('job-co-reading').textContent).toContain('Reading the change orders on this job')
    cleanup()
    const reload = vi.fn()
    renderCard({ result: null, reading: false, failure: { kind: 'server', message: 'The change orders on this job did not load.' }, reload })
    expect(screen.getByTestId('job-co-failed').textContent).toContain('The change orders on this job did not load.')
    expect(screen.queryByTestId('co-list')).toBeNull()
  })
})

describe('a change order’s bill on the job window (punch list #511)', () => {
  afterEach(() => {
    cleanup()
  })
  const OPEN: ChangeOrderBilling = { kind: 'open', lineCount: 2, openLineIds: ['f-1', 'f-2'] }
  const PART: ChangeOrderBilling = { kind: 'part', lineCount: 3, openLineIds: ['f-3'], bills: [{ id: 'inv-2', name: 'bill 2', draft: false, paid: false }] }
  const BILLED: ChangeOrderBilling = { kind: 'billed', lineCount: 2, bills: [{ id: 'inv-2', name: 'bill 2', draft: false, paid: false }], paid: false }
  const DRAFT: ChangeOrderBilling = { kind: 'draft', lineCount: 1, bills: [{ id: 'inv-3', name: 'bill 3', draft: true, paid: false }] }

  it('a row on no bill sits under Needs you as not billed yet, and Bill it hands the Bill tab its lines and leaves nothing', () => {
    const { onBill, onLeave } = renderCard(readOf(ROWS, {}, { a: OPEN }))
    const text = screen.getByTestId('co-list').textContent ?? ''
    expect(text).toContain('Needs you · 3')
    const rowA = screen.getByTestId('co-row-a')
    expect(rowA.textContent).toContain('On the job')
    expect(rowA.textContent).toContain('not billed yet')
    fireEvent.click(within(rowA).getByRole('button', { name: 'Bill it' }))
    expect(onBill).toHaveBeenCalledWith({ kind: 'bill_it', lineIds: ['f-1', 'f-2'] })
    expect(onLeave).not.toHaveBeenCalled()
  })

  it('a part billed row hands over only the lines on no bill', () => {
    const { onBill } = renderCard(readOf(ROWS, {}, { a: PART }))
    fireEvent.click(within(screen.getByTestId('co-row-a')).getByRole('button', { name: 'Bill it' }))
    expect(onBill).toHaveBeenCalledWith({ kind: 'bill_it', lineIds: ['f-3'] })
  })

  it('a billed row reads Billed under Done, and its door names the bill to go to', () => {
    const { onBill, onLeave } = renderCard(readOf(ROWS, {}, { a: BILLED }))
    expect(screen.getByTestId('co-list').textContent).toContain('Needs you · 2')
    // Done is folded while something needs a person.
    fireEvent.click(screen.getByRole('button', { name: /Done/ }))
    const rowA = screen.getByTestId('co-row-a')
    expect(rowA.textContent).toContain('Billed')
    fireEvent.click(within(rowA).getByRole('button', { name: 'Open bill 2' }))
    expect(onBill).toHaveBeenCalledWith({ kind: 'open_bill', billIds: ['inv-2'] })
    expect(onLeave).not.toHaveBeenCalled()
  })

  it('a row on a draft nobody sent needs a person and its door goes to that draft', () => {
    const { onBill } = renderCard(readOf(ROWS, {}, { a: DRAFT }))
    const rowA = screen.getByTestId('co-row-a')
    expect(rowA.textContent).toContain('not sent yet')
    fireEvent.click(within(rowA).getByRole('button', { name: 'Open bill 3' }))
    expect(onBill).toHaveBeenCalledWith({ kind: 'open_bill', billIds: ['inv-3'] })
  })

  it('a row no line remembers keeps On the job with no press and no word about a bill', () => {
    renderCard(readOf(ROWS, {}, {}))
    fireEvent.click(screen.getByRole('button', { name: /Done/ }))
    const rowA = screen.getByTestId('co-row-a')
    expect(rowA.textContent).toContain('On the job')
    expect(rowA.textContent).not.toContain('billed')
    expect(within(rowA).queryByRole('button', { name: /Bill it|Open bill|Open the bills/ })).toBeNull()
  })

  it('the money line adds On the job, not billed yet in amber, inside Now', () => {
    renderWithProviders(<JobChangeOrdersMoneyLine money={readOf(ROWS, {}, { a: OPEN }).result!.money} />)
    const text = screen.getByTestId('job-co-money').textContent ?? ''
    expect(text).toContain('Now$190,740.00')
    expect(text).toContain('On the job, not billed yet (1)+$6,240.00')
    expect(text.indexOf('Now')).toBeLessThan(text.indexOf('On the job, not billed yet'))
    expect(text.indexOf('On the job, not billed yet')).toBeLessThan(text.indexOf('Signed, not on the job'))
  })
})
