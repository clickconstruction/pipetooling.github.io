// @vitest-environment jsdom
/**
 * Render smokes for the *This contract* strip as a change order's page mounts it (punch list #491, PR 2): the
 * contract is read for the change order's bid and job, the strip draws from it, and the Google Doc copy is built
 * from the words and lines the page hands it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { OPEN_BID_EDIT_QUERY } from '../../contexts/BidPreviewModalContext'
import type { ChangeOrderContractRead } from '../../lib/changeOrders/changeOrderContractStripIo'
import type { ContractChangeOrderRow } from '../../lib/changeOrders/contractChangeOrders'

const h = vi.hoisted(() => ({
  load: vi.fn(),
  copy: vi.fn(),
  open: vi.fn(),
  putOnJob: vi.fn(),
  putOnBid: vi.fn(),
  searchBids: vi.fn(),
  openJobOnBill: vi.fn(),
}))

vi.mock('../../lib/changeOrders/changeOrderContractStripIo', () => ({ loadChangeOrderContract: h.load }))
vi.mock('../../lib/changeOrders/changeOrderOnJobIo', () => ({ putChangeOrderOnJob: h.putOnJob, putChangeOrderOnBid: h.putOnBid, searchBidsToPutOn: h.searchBids }))
vi.mock('../../hooks/useOpenJobOnBill', () => ({ useOpenJobOnBill: () => h.openJobOnBill }))
vi.mock('../../lib/copyRichHtmlToClipboard', () => ({ copyRichHtmlToClipboard: h.copy }))
vi.mock('../../lib/openInExternalBrowser', () => ({ openInExternalBrowser: h.open }))

import { EstimateChangeOrderContract, type EstimateChangeOrderContractProps } from './EstimateChangeOrderContract'

function coRow(over: Partial<ContractChangeOrderRow>): ContractChangeOrderRow {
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
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const JOB = { id: 'job-1', hcp_number: '2231', click_number: null, job_name: 'Cedar Hollow Bldg C', service_type_id: 'plumbing', development_id: 'site-1' }

const READ: ChangeOrderContractRead = {
  bid: { id: 'bid-1', bid_number: '412', project_name: 'Cedar Hollow Bldg C', service_type_id: 'plumbing', agreed_value: 184500, bid_value: null, development_id: 'site-1', address: '410 Cedar Hollow Dr', service_type_name: 'Electrical' },
  jobs: [JOB],
  bidJobs: [JOB],
  site: { id: 'site-1', name: 'Cedar Hollow Phase 2' },
  rows: [
    coRow({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, created_at: '2026-11-10T16:00:00Z' }),
    coRow({ id: 'c', estimate_number: 318, status: 'draft', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z' }),
  ],
  billing: {},
}

const PROPS: EstimateChangeOrderContractProps = {
  row: { id: 'c', bid_id: 'bid-1', job_ledger_id: null, status: 'draft', total_cents: 1187500 },
  doc: {
    change_order_fields: { description_of_change: 'Reroute the 4-inch main at the footing', reason_for_change: 'New footing at grid C4' },
    line_items_snapshot: [{ line_item: 'Reroute', description: '', quantity: 1, unit_price_cents: 1187500, amount_cents: 1187500 }],
  },
  title: 'Change order 2 — Cedar Hollow Bldg C',
  customerName: 'Ridgeway Builders',
  customerAddress: '12 Ridgeway Rd',
  forAddress: '',
  finalCopyUrl: '',
  onChanged: () => {},
  onOpenCreateJob: () => {},
}

describe('EstimateChangeOrderContract', () => {
  beforeEach(() => {
    h.load.mockReset()
    h.copy.mockReset()
    h.open.mockReset()
    h.load.mockResolvedValue(READ)
    h.copy.mockResolvedValue(undefined)
    h.putOnJob.mockReset()
    h.putOnJob.mockResolvedValue(undefined)
    h.putOnBid.mockReset()
    h.putOnBid.mockResolvedValue(undefined)
    h.searchBids.mockReset()
    h.openJobOnBill.mockReset()
    h.searchBids.mockResolvedValue([{ id: 'bid-9', bid_number: '430', project_name: 'Quarry Lofts', service_type_id: 'plumbing', address: '88 Quarry Ln' }])
  })
  afterEach(() => {
    cleanup()
  })

  it('reads the contract for the change order’s bid and job, and draws its doors, sum and chips', async () => {
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
    expect(screen.getByRole('status').textContent).toBe('Reading this contract…')
    await screen.findByTestId('co-contract-doors')
    expect(h.load).toHaveBeenCalledWith({ estimateId: 'c', bidId: 'bid-1', jobLedgerId: null })
    expect(screen.getByRole('link', { name: /412 Cedar Hollow Bldg C/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /2231/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Cedar Hollow Phase 2/ })).toBeTruthy()
    expect(screen.getByTestId('co-list-sum').textContent).toContain('Now$190,740.00')
    expect(screen.getByText('CO 2 · this one')).toBeTruthy()
  })

  it('says the bid has no bid value yet when the bid keeps no price, and stays quiet when it has one (finding 1076)', async () => {
    h.load.mockResolvedValue({ ...READ, bid: { ...READ.bid!, agreed_value: null, bid_value: null } })
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
    const line = await screen.findByTestId('co-contract-no-price')
    expect(line.textContent).toContain('The bid has no bid value yet.')
    // The address opens the bid's window, by the word the Bids page itself reads (finding 1082).
    expect(OPEN_BID_EDIT_QUERY).toBe('openBidEdit')
    expect(within(line).getByRole('link', { name: /Open the bid/ }).getAttribute('href')).toBe(`/bids?tab=bid-board&bidId=bid-1&${OPEN_BID_EDIT_QUERY}=1`)
    expect(screen.getByTestId('co-list-sum').textContent).toContain('Now—')
    cleanup()
    h.load.mockResolvedValue(READ)
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
    await screen.findByTestId('co-contract-doors')
    expect(screen.queryByTestId('co-contract-no-price')).toBeNull()
  })

  it('reads the contract again when the change order’s own standing changes', async () => {
    const view = renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
    await screen.findByTestId('co-contract-doors')
    expect(h.load).toHaveBeenCalledTimes(1)
    view.rerender(<EstimateChangeOrderContract {...PROPS} row={{ ...PROPS.row, status: 'sent' }} />)
    await waitFor(() => expect(h.load).toHaveBeenCalledTimes(2))
  })

  it('copies the change order from the words and lines the page holds, numbered on the contract, and opens the trade’s template', async () => {
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
    await screen.findByTestId('co-contract-doors')
    fireEvent.click(screen.getByRole('button', { name: 'Copy & open Google Doc' }))
    await waitFor(() => expect(h.open).toHaveBeenCalledTimes(1))
    const [html, text] = h.copy.mock.calls[0] as [string, string]
    expect(html).toContain('Change Order No. 2')
    expect(html).toContain('Ridgeway Builders')
    expect(html).toContain('Cedar Hollow Bldg C')
    expect(html).toContain('410 Cedar Hollow Dr')
    expect(html).toContain('Reroute the 4-inch main at the footing')
    expect(text).toContain('11,875.00')
    // The form's three sections ride along (card #491): the day, the contract summary over the bid's other
    // signed change order, and the terms.
    expect(text).toMatch(/^Change Order No\. 2\nDate issued: [A-Z][a-z]+ \d{1,2}, \d{4}\n/)
    expect(text).toContain('Contract Summary\nOriginal contract price: $184,500.00\nEarlier signed change orders (1): $6,240.00\nThis change order: $11,875.00\nRevised contract price: $202,615.00')
    expect(text).toContain('\nTerms\n1. ')
    expect(html).toContain('<strong>Contract Summary</strong>')
    expect(html).toContain('<strong>Terms</strong>')
    // The electrical template, since the bid is an electrical one.
    expect(String(h.open.mock.calls[0]?.[0])).toContain('1WO7egdTaavsl3YABBc7cR9va-IwmF9PTdIubxDw7ips')
    expect(screen.getByText('Change order 2 is copied. Paste it into the Google Doc that opens.')).toBeTruthy()
  })

  it('copies a change order that names no bid under its own title and address, with no number', async () => {
    h.load.mockResolvedValue({ bid: null, jobs: [], bidJobs: [], site: null, rows: [] })
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={{ ...PROPS.row, bid_id: null }} forAddress="88 Quarry Ln" />)
    await screen.findByText('This change order names no bid, so its contract cannot be added up here.')
    fireEvent.click(screen.getByRole('button', { name: 'Copy & open Google Doc' }))
    await waitFor(() => expect(h.open).toHaveBeenCalledTimes(1))
    const [html] = h.copy.mock.calls[0] as [string, string]
    expect(html).not.toContain('Change Order No.')
    expect(html).toContain('88 Quarry Ln')
    // No bid, so no contract to sum. The day and the terms still print.
    expect(html).not.toContain('Contract Summary')
    expect(html).toContain('Date issued: ')
    expect(html).toContain('<strong>Terms</strong>')
    expect(screen.getByText('The change order is copied. Paste it into the Google Doc that opens.')).toBeTruthy()
  })

  it('names why the copy failed and opens no Google Doc', async () => {
    h.copy.mockRejectedValue(new Error('Write permission denied.'))
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
    await screen.findByTestId('co-contract-doors')
    fireEvent.click(screen.getByRole('button', { name: 'Copy & open Google Doc' }))
    await screen.findByText(/Write permission denied/)
    expect(h.open).not.toHaveBeenCalled()
  })

  it('names why the contract could not be read, and reads it again on the press', async () => {
    h.load.mockRejectedValueOnce(new Error('Failed to fetch'))
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Read it again' }))
    await screen.findByTestId('co-contract-doors')
    expect(h.load).toHaveBeenCalledTimes(2)
  })

  it('shows the final copy the page holds as a door', async () => {
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} finalCopyUrl="https://docs.google.com/document/d/abc/edit" />)
    await screen.findByTestId('co-contract-doors')
    expect(screen.getByRole('link', { name: /Final copy/ }).getAttribute('href')).toBe('https://docs.google.com/document/d/abc/edit')
  })

  describe('a signed change order that is on no job', () => {
    const SIGNED = { ...PROPS.row, status: 'customer_accepted' }
    const SIGNED_READ = { ...READ, rows: [READ.rows[0]!, { ...READ.rows[1]!, status: 'customer_accepted' }] }

    it('goes on the bid’s one job after a confirm that names the job, and the page reads its row again', async () => {
      h.load.mockResolvedValue(SIGNED_READ)
      const onChanged = vi.fn()
      const onOpenCreateJob = vi.fn()
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={SIGNED} onChanged={onChanged} onOpenCreateJob={onOpenCreateJob} />)
      const band = await screen.findByTestId('co-contract-needs-you')
      expect(band.textContent).toContain('Signed and not on J2231 yet.')
      fireEvent.click(within(band).getByRole('button', { name: 'Put on job J2231' }))
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog.textContent).toContain('Put change order 2 on J2231?')
      expect(dialog.textContent).toContain('The job price goes up by $11,875.00.')
      expect(h.putOnJob).not.toHaveBeenCalled()
      fireEvent.click(within(dialog).getByRole('button', { name: 'Put on job J2231' }))
      await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
      expect(h.putOnJob).toHaveBeenCalledWith({ estimate: { id: 'c', line_items_snapshot: PROPS.doc.line_items_snapshot, total_cents: 1187500 }, jobId: 'job-1' })
      expect(screen.getByText('Change order 2 is on J2231.')).toBeTruthy()
      expect(onOpenCreateJob).not.toHaveBeenCalled()
    })

    it('says how many on the job were told once it is on the job (punch list #494)', async () => {
      h.load.mockResolvedValue(SIGNED_READ)
      h.putOnJob.mockResolvedValueOnce({ told: 3, pushed: 2, held: 1, already: false })
      const onChanged = vi.fn()
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={SIGNED} onChanged={onChanged} onOpenCreateJob={vi.fn()} />)
      const band = await screen.findByTestId('co-contract-needs-you')
      fireEvent.click(within(band).getByRole('button', { name: 'Put on job J2231' }))
      fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Put on job J2231' }))
      await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
      expect(screen.getByText('Change order 2 is on J2231. Told 3 on the job.')).toBeTruthy()
    })

    it('opens the page’s Create job window when the bid has no one job to pick', async () => {
      h.load.mockResolvedValue({ ...SIGNED_READ, jobs: [], bidJobs: [] })
      const onOpenCreateJob = vi.fn()
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={SIGNED} onOpenCreateJob={onOpenCreateJob} />)
      const band = await screen.findByTestId('co-contract-needs-you')
      expect(band.textContent).toContain('Signed and not on a job yet.')
      fireEvent.click(within(band).getByRole('button', { name: 'Put on job' }))
      expect(onOpenCreateJob).toHaveBeenCalledTimes(1)
      expect(h.putOnJob).not.toHaveBeenCalled()
    })

    it('names why it did not go on the job, and reads nothing again', async () => {
      h.load.mockResolvedValue(SIGNED_READ)
      h.putOnJob.mockRejectedValue(new Error('estimate is already linked to a job'))
      const onChanged = vi.fn()
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={SIGNED} onChanged={onChanged} />)
      fireEvent.click(within(await screen.findByTestId('co-contract-needs-you')).getByRole('button', { name: 'Put on job J2231' }))
      fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Put on job J2231' }))
      expect(await screen.findByText(/estimate is already linked to a job/)).toBeTruthy()
      expect(onChanged).not.toHaveBeenCalled()
    })

    it('draws no band on a draft, a sent one, or one already on a job', async () => {
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
      await screen.findByTestId('co-contract-doors')
      expect(screen.queryByTestId('co-contract-needs-you')).toBeNull()
      cleanup()
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={{ ...SIGNED, job_ledger_id: 'job-1' }} />)
      await screen.findByTestId('co-contract-doors')
      expect(screen.queryByTestId('co-contract-needs-you')).toBeNull()
    })
  })

  describe('a change order on a job, and its bill (PR 8)', () => {
    const ON_JOB_ROW = { id: 'c', bid_id: 'bid-1', job_ledger_id: 'job-1', status: 'customer_accepted', total_cents: 1187500 }
    const rows = [coRow({ id: 'c', estimate_number: 318, status: 'customer_accepted', total_cents: 1187500, job_ledger_id: 'job-1', acceptor_consented_at: '2026-12-03T15:00:00Z' })]

    it('asks for its own lines by its id', async () => {
      h.load.mockResolvedValue({ ...READ, rows, billing: {} })
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={ON_JOB_ROW} />)
      await screen.findByTestId('co-contract-doors')
      expect(h.load).toHaveBeenCalledWith({ estimateId: 'c', bidId: 'bid-1', jobLedgerId: 'job-1' })
    })

    it('says it is not billed yet, and Bill it opens the job’s Bill tab with its open lines ticked', async () => {
      h.load.mockResolvedValue({ ...READ, rows, billing: { c: { kind: 'open', lineCount: 2, openLineIds: ['l1', 'l2'] } } })
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={ON_JOB_ROW} />)
      const band = await screen.findByTestId('co-contract-needs-you')
      expect(band.textContent).toContain('On J2231 and not billed yet.')
      fireEvent.click(within(band).getByRole('button', { name: 'Bill it' }))
      expect(h.openJobOnBill).toHaveBeenCalledTimes(1)
      expect(h.openJobOnBill.mock.calls[0]?.slice(0, 2)).toEqual(['job-1', ['l1', 'l2']])
      // The job window saved: the contract is read again.
      const before = h.load.mock.calls.length
      ;(h.openJobOnBill.mock.calls[0]?.[2] as () => void)()
      await waitFor(() => expect(h.load.mock.calls.length).toBe(before + 1))
    })

    it('says how much of it is on a bill, and still offers Bill it for the rest', async () => {
      const bills = [{ id: 'b', name: 'bill 2', draft: false, paid: false }]
      h.load.mockResolvedValue({ ...READ, rows, billing: { c: { kind: 'part', lineCount: 3, openLineIds: ['l3'], bills } } })
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={ON_JOB_ROW} />)
      const band = await screen.findByTestId('co-contract-needs-you')
      expect(band.textContent).toContain('On J2231, 2 of 3 lines on bill 2.')
      fireEvent.click(within(band).getByRole('button', { name: 'Bill it' }))
      expect(h.openJobOnBill.mock.calls[0]?.slice(0, 2)).toEqual(['job-1', ['l3']])
    })

    it('on a draft nobody sent, the press opens the bill and ticks nothing', async () => {
      const bills = [{ id: 'b', name: 'bill 2', draft: true, paid: false }]
      h.load.mockResolvedValue({ ...READ, rows, billing: { c: { kind: 'draft', lineCount: 1, bills } } })
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={ON_JOB_ROW} />)
      const band = await screen.findByTestId('co-contract-needs-you')
      expect(band.textContent).toContain('On J2231, on bill 2, not sent yet.')
      fireEvent.click(within(band).getByRole('button', { name: 'Open bill 2' }))
      expect(h.openJobOnBill.mock.calls[0]?.slice(0, 2)).toEqual(['job-1', []])
    })

    it('reads Billed on its bill as a quiet line, with no amber band', async () => {
      const bills = [{ id: 'b', name: 'bill 2', draft: false, paid: true }]
      h.load.mockResolvedValue({ ...READ, rows, billing: { c: { kind: 'billed', lineCount: 2, bills, paid: true } } })
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={ON_JOB_ROW} />)
      const line = await screen.findByTestId('co-contract-standing')
      expect(line.textContent).toContain('Billed on bill 2 · paid.')
      expect(screen.queryByTestId('co-contract-needs-you')).toBeNull()
      expect(within(line).getByRole('button', { name: 'Open bill 2' })).toBeTruthy()
    })

    it('distinguishes a legacy change order from a failed billing read and retries', async () => {
      h.load.mockResolvedValue({ ...READ, rows, billing: {} })
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={ON_JOB_ROW} />)
      await screen.findByTestId('co-contract-doors')
      expect(screen.queryByTestId('co-contract-needs-you')).toBeNull()
      expect(screen.queryByTestId('co-contract-standing')).toBeNull()
      cleanup()
      h.load.mockResolvedValueOnce({ ...READ, rows, billing: null })
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={ON_JOB_ROW} />)
      expect((await screen.findByRole('alert')).textContent).toContain('Billing unavailable')
      expect(screen.queryByRole('button', { name: 'Bill it' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Retry billing' }))
      await screen.findByTestId('co-contract-doors')
      expect(screen.queryByTestId('co-contract-needs-you')).toBeNull()
    })
  })

  describe('a change order that names no bid', () => {
    const NO_BID = { bid: null, jobs: [], bidJobs: [], site: null, rows: [], billing: null }

    it('is put on a bid found by search, after a confirm that names the bid', async () => {
      h.load.mockResolvedValue(NO_BID)
      const onChanged = vi.fn()
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={{ ...PROPS.row, bid_id: null }} onChanged={onChanged} />)
      fireEvent.click(await screen.findByRole('button', { name: 'Put it on a bid' }))
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'quarry' } })
      fireEvent.click(await screen.findByRole('button', { name: /430 Quarry Lofts/ }))
      // Finding 1072: the read is handed the trades' prefixes, so a number typed as it is printed finds its bid.
      expect(h.searchBids).toHaveBeenCalledWith('quarry', expect.any(Object))
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog.textContent).toContain('Put this change order on B430 Quarry Lofts?')
      expect(dialog.textContent).toContain('takes its number on the contract')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Put on this bid' }))
      await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
      expect(h.putOnBid).toHaveBeenCalledWith({ estimateId: 'c', bidId: 'bid-9' })
      expect(screen.getByText('This change order is on B430 Quarry Lofts.')).toBeTruthy()
    })

    it('says the job follows when the change order is already on one', async () => {
      h.load.mockResolvedValue(NO_BID)
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={{ ...PROPS.row, bid_id: null, status: 'customer_accepted', job_ledger_id: 'job-7' }} />)
      fireEvent.click(await screen.findByRole('button', { name: 'Put it on a bid' }))
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'quarry' } })
      fireEvent.click(await screen.findByRole('button', { name: /430 Quarry Lofts/ }))
      expect((await screen.findByRole('alertdialog')).textContent).toContain('The job it is on takes this bid too, when the job names none.')
    })

    it('names why it did not go on the bid', async () => {
      h.load.mockResolvedValue(NO_BID)
      h.putOnBid.mockRejectedValue(new Error('The change order did not take the bid.'))
      const onChanged = vi.fn()
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={{ ...PROPS.row, bid_id: null }} onChanged={onChanged} />)
      fireEvent.click(await screen.findByRole('button', { name: 'Put it on a bid' }))
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'quarry' } })
      fireEvent.click(await screen.findByRole('button', { name: /430 Quarry Lofts/ }))
      fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Put on this bid' }))
      expect(await screen.findByText(/did not take the bid/)).toBeTruthy()
      expect(onChanged).not.toHaveBeenCalled()
    })

    it('offers no press on a sent one, and says when it can take a bid', async () => {
      h.load.mockResolvedValue(NO_BID)
      renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={{ ...PROPS.row, bid_id: null, status: 'sent' }} />)
      expect(await screen.findByText('It can go on a bid once the customer signs it.')).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Put it on a bid' })).toBeNull()
    })
  })
})
