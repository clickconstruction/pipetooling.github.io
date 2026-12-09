// @vitest-environment jsdom
/**
 * Render smokes for the *This contract* strip on a change order's page (punch list #491, PR 2): the doors,
 * the sum, the chips of the other change orders, the final copy and the Google Doc copy.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { contractChangeOrders, type ContractChangeOrderRow } from '../../lib/changeOrders/contractChangeOrders'
import { siblingChips, type ContractDoor } from '../../lib/changeOrders/changeOrderContractStrip'
import { ChangeOrderContractStrip, type ChangeOrderContractStripProps } from './ChangeOrderContractStrip'

function row(over: Partial<ContractChangeOrderRow>): ContractChangeOrderRow {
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

const ROWS = [
  row({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, created_at: '2026-11-10T16:00:00Z' }),
  row({ id: 'b', estimate_number: 309, status: 'declined', total_cents: 930000, created_at: '2026-11-14T16:00:00Z' }),
  row({ id: 'c', estimate_number: 318, status: 'sent', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z' }),
]

const DOORS: ContractDoor[] = [
  { kind: 'bid', label: 'Bid', words: 'BP412 Cedar Hollow Bldg C', href: '/bids?tab=change-order&bidId=bid-1' },
  { kind: 'job', label: 'Job', words: 'JP2231', href: '/jobs?edit=job-1' },
  { kind: 'site', label: 'Site', words: 'Cedar Hollow Phase 2', href: '/developments/site-1' },
]

function renderStrip(over: Partial<ChangeOrderContractStripProps> = {}) {
  const list = contractChangeOrders({ bid: { agreed_value: 184500 }, rows: ROWS, now: new Date('2026-12-08T18:00:00Z') })
  const onCopyDoc = vi.fn()
  const onRetry = vi.fn()
  renderWithProviders(
    <ChangeOrderContractStrip loading={false} failure={null} onRetry={onRetry} doors={DOORS} hasBid list={list} chips={siblingChips(list, 'c')} showMoney finalCopyUrl={null} onCopyDoc={onCopyDoc} {...over} />,
  )
  return { onCopyDoc, onRetry }
}

describe('ChangeOrderContractStrip', () => {
  afterEach(() => {
    cleanup()
  })

  it('names the bid, the job and the site as doors', () => {
    renderStrip()
    const doors = within(screen.getByTestId('co-contract-doors'))
    expect(doors.getByRole('link', { name: /BP412 Cedar Hollow Bldg C/ }).getAttribute('href')).toBe('/bids?tab=change-order&bidId=bid-1')
    expect(doors.getByRole('link', { name: /JP2231/ }).getAttribute('href')).toBe('/jobs?edit=job-1')
    expect(doors.getByRole('link', { name: /Cedar Hollow Phase 2/ }).getAttribute('href')).toBe('/developments/site-1')
  })

  it('keeps Contract and Now blank for a bid with no price, and says why under the sum with the bid’s door (finding 1076)', () => {
    const list = contractChangeOrders({ bid: { agreed_value: null, bid_value: null }, rows: ROWS, now: new Date('2026-12-08T18:00:00Z') })
    renderStrip({ list, noPrice: { words: 'The bid has no bid value yet.', door: { words: 'Open the bid', href: '/bids?tab=bid-board&bidId=bid-1' } } })
    const sum = screen.getByTestId('co-list-sum').textContent ?? ''
    expect(sum).toContain('Contract—')
    expect(sum).toContain('Now—')
    const line = within(screen.getByTestId('co-contract-no-price'))
    expect(line.getByText('The bid has no bid value yet.')).toBeTruthy()
    expect(line.getByRole('link', { name: /Open the bid/ }).getAttribute('href')).toBe('/bids?tab=bid-board&bidId=bid-1')
  })

  it('draws no such line for a bid that has a price', () => {
    renderStrip()
    expect(screen.queryByTestId('co-contract-no-price')).toBeNull()
  })

  it('draws the contract sum as it stands now, the same lines as the list on Bids', () => {
    renderStrip()
    const sum = screen.getByTestId('co-list-sum').textContent ?? ''
    expect(sum).toContain('Contract$184,500.00')
    expect(sum).toContain('Signed change orders (1)+$6,240.00')
    expect(sum).toContain('Now$190,740.00')
    expect(sum).toContain('Waiting on the customer (1)+$11,875.00')
  })

  it('rules the sum over the amounts alone, so it never reads as one more line between the panel’s sections', () => {
    renderStrip()
    const ruled = screen.getByTestId('co-list-sum').querySelectorAll<HTMLElement>('[data-sum-rule="amounts"]')
    expect(ruled).toHaveLength(1)
    const amount = ruled[0]!
    expect(amount.textContent).toBe('$190,740.00')
    expect(amount.style.borderTop).toBe('2px solid var(--text-muted)')
    // The word beside it keeps the same room and draws no rule.
    const label = amount.previousElementSibling as HTMLElement
    expect(label.textContent).toBe('Now')
    expect(label.style.borderTop).toBe('2px solid transparent')
    expect(label.style.paddingTop).toBe(amount.style.paddingTop)
  })

  it('draws a chip for each change order: the others open their pages, this one does not', () => {
    renderStrip()
    const chips = within(screen.getByTestId('co-contract-chips'))
    expect(chips.getByRole('link', { name: 'CO 1 · Signed' }).getAttribute('href')).toBe('/estimates/301')
    expect(chips.getByRole('link', { name: 'CO 2 · Declined' }).getAttribute('href')).toBe('/estimates/309')
    expect(chips.queryByRole('link', { name: /this one/ })).toBeNull()
    expect(chips.getByText('CO 3 · this one').getAttribute('aria-current')).toBe('page')
  })

  it('says a change order with no bid names none, and draws no sum', () => {
    renderStrip({ hasBid: false, doors: [], list: null, chips: [], showMoney: false })
    expect(screen.getByText('This change order names no bid, so its contract cannot be added up here.')).toBeTruthy()
    expect(screen.queryByTestId('co-list-sum')).toBeNull()
    expect(screen.queryByTestId('co-contract-chips')).toBeNull()
    // The Google Doc copy needs no bid.
    expect(screen.getByRole('button', { name: 'Copy & open Google Doc' })).toBeTruthy()
  })

  it('keeps the amounts from a person the bid was not read for', () => {
    renderStrip({ showMoney: false })
    expect(screen.queryByTestId('co-list-sum')).toBeNull()
    expect(screen.getByTestId('co-contract-chips')).toBeTruthy()
  })

  it('offers the final copy as a door when a link is kept', () => {
    renderStrip({ finalCopyUrl: 'https://docs.google.com/document/d/abc/edit', onAddFinalCopy: vi.fn() })
    const door = screen.getByRole('link', { name: /Final copy/ })
    expect(door.getAttribute('href')).toBe('https://docs.google.com/document/d/abc/edit')
    expect(door.getAttribute('target')).toBe('_blank')
    expect(screen.queryByRole('button', { name: /Add the final copy/ })).toBeNull()
  })

  it('offers to add the link on a draft that keeps none, and nothing on one already sent', () => {
    const onAddFinalCopy = vi.fn()
    renderStrip({ onAddFinalCopy })
    fireEvent.click(screen.getByRole('button', { name: 'Add the final copy’s link' }))
    expect(onAddFinalCopy).toHaveBeenCalledTimes(1)
    cleanup()
    renderStrip()
    expect(screen.queryByRole('button', { name: /Add the final copy/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Final copy/ })).toBeNull()
  })

  it('copies the change order on its press', () => {
    const { onCopyDoc } = renderStrip()
    fireEvent.click(screen.getByRole('button', { name: 'Copy & open Google Doc' }))
    expect(onCopyDoc).toHaveBeenCalledTimes(1)
  })

  it('says it is reading, and keeps the Google Doc copy up meanwhile', () => {
    renderStrip({ loading: true, doors: [], list: null, chips: [] })
    expect(screen.getByRole('status').textContent).toBe('Reading this contract…')
    expect(screen.queryByTestId('co-contract-doors')).toBeNull()
    expect(screen.getByRole('button', { name: 'Copy & open Google Doc' })).toBeTruthy()
  })

  it('names why a read failed and offers to read it again', () => {
    const { onRetry } = renderStrip({ failure: 'permission denied for table bids', doors: [], list: null, chips: [] })
    expect(screen.getByRole('alert').textContent).toContain('This contract could not be read: permission denied for table bids')
    fireEvent.click(screen.getByRole('button', { name: 'Read it again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('co-contract-doors')).toBeNull()
  })

  it('draws what needs you above the copy, with its press', () => {
    renderStrip({ needsYou: { words: 'Signed and not on JP2231 yet.', press: <button type="button">Put on job JP2231</button> } })
    const band = screen.getByTestId('co-contract-needs-you')
    expect(band.textContent).toContain('Signed and not on JP2231 yet.')
    expect(within(band).getByRole('button', { name: 'Put on job JP2231' })).toBeTruthy()
  })

  it('draws a billed change order’s standing as a quiet line with the door to its bill, and no amber band', () => {
    renderStrip({ standing: { words: 'Billed on bill 2.', press: <button type="button">Open bill 2</button> } })
    const line = screen.getByTestId('co-contract-standing')
    expect(line.textContent).toContain('Billed on bill 2.')
    expect(within(line).getByRole('button', { name: 'Open bill 2' })).toBeTruthy()
    expect(screen.queryByTestId('co-contract-needs-you')).toBeNull()
  })

  it('draws the no-bid press beside the words that say it names none, and never on a change order with a bid', () => {
    renderStrip({ hasBid: false, doors: [], list: null, chips: [], noBidPress: <button type="button">Put it on a bid</button> })
    expect(within(screen.getByTestId('co-contract-doors')).getByRole('button', { name: 'Put it on a bid' })).toBeTruthy()
    cleanup()
    renderStrip({ noBidPress: <button type="button">Put it on a bid</button> })
    expect(screen.queryByRole('button', { name: 'Put it on a bid' })).toBeNull()
  })
})
