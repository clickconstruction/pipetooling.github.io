// @vitest-environment jsdom
/**
 * Render smokes for the *This contract* strip as a change order's page mounts it (punch list #491, PR 2): the
 * contract is read for the change order's bid and job, the strip draws from it, and the Google Doc copy is built
 * from the words and lines the page hands it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { ChangeOrderContractRead } from '../../lib/changeOrders/changeOrderContractStripIo'
import type { ContractChangeOrderRow } from '../../lib/changeOrders/contractChangeOrders'

const h = vi.hoisted(() => ({
  load: vi.fn(),
  copy: vi.fn(),
  open: vi.fn(),
}))

vi.mock('../../lib/changeOrders/changeOrderContractStripIo', () => ({ loadChangeOrderContract: h.load }))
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

const READ: ChangeOrderContractRead = {
  bid: { id: 'bid-1', bid_number: '412', project_name: 'Cedar Hollow Bldg C', service_type_id: 'plumbing', agreed_value: 184500, bid_value: null, development_id: 'site-1', address: '410 Cedar Hollow Dr', service_type_name: 'Electrical' },
  jobs: [{ id: 'job-1', hcp_number: '2231', click_number: null, job_name: 'Cedar Hollow Bldg C', service_type_id: 'plumbing', development_id: 'site-1' }],
  site: { id: 'site-1', name: 'Cedar Hollow Phase 2' },
  rows: [
    coRow({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, created_at: '2026-11-10T16:00:00Z' }),
    coRow({ id: 'c', estimate_number: 318, status: 'draft', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z' }),
  ],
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
}

describe('EstimateChangeOrderContract', () => {
  beforeEach(() => {
    h.load.mockReset()
    h.copy.mockReset()
    h.open.mockReset()
    h.load.mockResolvedValue(READ)
    h.copy.mockResolvedValue(undefined)
  })
  afterEach(() => {
    cleanup()
  })

  it('reads the contract for the change order’s bid and job, and draws its doors, sum and chips', async () => {
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} />)
    expect(screen.getByRole('status').textContent).toBe('Reading this contract…')
    await screen.findByTestId('co-contract-doors')
    expect(h.load).toHaveBeenCalledWith({ bidId: 'bid-1', jobLedgerId: null })
    expect(screen.getByRole('link', { name: /412 Cedar Hollow Bldg C/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /2231/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Cedar Hollow Phase 2/ })).toBeTruthy()
    expect(screen.getByTestId('co-list-sum').textContent).toContain('Now$190,740.00')
    expect(screen.getByText('CO 2 · this one')).toBeTruthy()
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
    // The electrical template, since the bid is an electrical one.
    expect(String(h.open.mock.calls[0]?.[0])).toContain('1WO7egdTaavsl3YABBc7cR9va-IwmF9PTdIubxDw7ips')
    expect(screen.getByText('Change order 2 is copied. Paste it into the Google Doc that opens.')).toBeTruthy()
  })

  it('copies a change order that names no bid under its own title and address, with no number', async () => {
    h.load.mockResolvedValue({ bid: null, jobs: [], site: null, rows: [] })
    renderWithProviders(<EstimateChangeOrderContract {...PROPS} row={{ ...PROPS.row, bid_id: null }} forAddress="88 Quarry Ln" />)
    await screen.findByText('This change order names no bid, so its contract cannot be added up here.')
    fireEvent.click(screen.getByRole('button', { name: 'Copy & open Google Doc' }))
    await waitFor(() => expect(h.open).toHaveBeenCalledTimes(1))
    const [html] = h.copy.mock.calls[0] as [string, string]
    expect(html).not.toContain('Change Order No.')
    expect(html).toContain('88 Quarry Ln')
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
})
