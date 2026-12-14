// @vitest-environment jsdom
/**
 * Render smokes for the change orders list across a site (punch list #491, PR 5): the Development page hands it a
 * site's lines, the site's own sum is drawn above the rows, a job leads each row, and the page draws the frame.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { MemberBid, MemberJob, Members } from '../../lib/developments/overview'
import { gcDeskChangeOrderLines } from '../../lib/changeOrders/gcDeskChangeOrders'
import { buildSiteChangeOrders, siteGcDeskLines, type SiteChangeOrderRow } from '../../lib/developments/siteChangeOrders'
import { SiteChangeOrdersList } from './SiteChangeOrdersList'

const NOW = new Date('2026-12-08T18:00:00Z')

const MEMBERS: Members = {
  bids: [{ id: 'bid-a', project_name: 'Bldg A plumbing', bid_number: '410' } as MemberBid],
  jobs: [{ id: 'job-a', job_name: 'Bldg A', bid_id: 'bid-a', hcp_number: '2229' } as MemberJob, { id: 'job-b', job_name: 'Bldg B', bid_id: null, hcp_number: '2230' } as MemberJob],
}

function row(over: Partial<SiteChangeOrderRow> & { id: string }): SiteChangeOrderRow {
  return { estimate_number: 300, title: 'Change order', status: 'draft', total_cents: 0, created_at: '2026-11-10T16:00:00Z', sent_at: null, acceptor_consented_at: null, acceptor_printed_name: null, customer_email: null, job_ledger_id: null, bid_id: null, change_order_fields: null, customer_attachment_url: null, ...over }
}

const ROWS = [
  row({ id: 'a2', estimate_number: 315, bid_id: 'bid-a', status: 'customer_accepted', total_cents: 465000, created_at: '2026-11-28T16:00:00Z', sent_at: '2026-11-29T16:00:00Z', acceptor_consented_at: '2026-12-03T15:00:00Z', acceptor_printed_name: 'Marla Quist', change_order_fields: { description_of_change: 'Lav faucets to the owner’s pick' } }),
  row({ id: 'b1', estimate_number: 321, job_ledger_id: 'job-b', status: 'sent', total_cents: 320000, created_at: '2026-12-05T16:00:00Z', sent_at: '2026-12-06T16:00:00Z', customer_email: 'marla@example.com', change_order_fields: { description_of_change: 'Hose bibb at the trash enclosure' } }),
]

function renderSite(over: { showMoney?: boolean } = {}) {
  const site = buildSiteChangeOrders({ members: MEMBERS, rows: ROWS, bidLabel: (b) => `B-${b.bid_number}`, jobLabel: (j) => `JP-${j.hcp_number}`, now: NOW })
  const onPress = vi.fn()
  const onOpen = vi.fn()
  renderWithProviders(
    <SiteChangeOrdersList site={site} showMoney={over.showMoney ?? true} onPress={onPress} onOpen={onOpen} />,
  )
  return { onPress, onOpen }
}

afterEach(cleanup)

describe('SiteChangeOrdersList: the change orders across a site', () => {
  it('draws the site’s own sum, the signed one not on a job in amber, and no contract line', () => {
    renderSite()
    const sum = screen.getByTestId('co-site-sum')
    expect(screen.queryByTestId('co-list-sum')).toBeNull()
    expect(sum.textContent).toContain('Signed on this site (1)')
    expect(sum.textContent).toContain('Signed, not on the job yet (1)')
    expect(sum.textContent).toContain('Waiting on the customer (1)')
    expect(sum.textContent).not.toContain('Contract')
    expect(sum.querySelectorAll('[data-warn="1"]')).toHaveLength(1)
    expect(sum.textContent).toContain('+$4,650.00')
  })

  it('shows unavailable billing outside Done without exposing amounts or hiding other work', () => {
    const onJob = row({ id: 'a1', bid_id: 'bid-a', status: 'customer_accepted', total_cents: 215000, job_ledger_id: 'job-a' })
    const site = buildSiteChangeOrders({ members: MEMBERS, rows: [...ROWS, onJob], billing: null, bidLabel: () => 'Bid', jobLabel: () => 'Job', now: NOW })
    const retry = vi.fn()
    renderWithProviders(<SiteChangeOrdersList site={site} showMoney={false} onRetryBilling={retry} onPress={vi.fn()} onOpen={vi.fn()} />)
    expect(screen.getByRole('alert').textContent).toContain('Billing unavailable')
    expect(screen.getByTestId('co-row-a1')).toBeTruthy()
    expect(screen.getByTestId('co-row-a2')).toBeTruthy()
    expect(screen.getByTestId('co-list').textContent).not.toContain('$')
    expect(screen.queryByRole('button', { name: /Done/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry billing' }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('leads each row with its job', () => {
    renderSite()
    expect(within(screen.getByTestId('co-row-a2')).getByTestId('co-row-lead').textContent).toBe('JP-2229 Bldg A')
    expect(within(screen.getByTestId('co-row-b1')).getByTestId('co-row-lead').textContent).toBe('JP-2230 Bldg B')
  })

  it('draws no frame and no heading of its own: the page’s card gives both', () => {
    renderSite()
    const list = screen.getByTestId('co-list')
    expect(within(list).queryByRole('heading')).toBeNull()
    expect(list.getAttribute('aria-label')).toBe('Change orders on this site')
    expect(list.style.border).toBe('')
  })

  it('names the job in the status window a press on the path opens', () => {
    renderSite()
    fireEvent.click(screen.getByRole('button', { name: /Status of change order 1: Signed/ }))
    expect(screen.getByTestId('co-status-lead').textContent).toBe('JP-2229 Bldg A')
  })

  it('hands the row’s press and its name to the page', () => {
    const { onPress, onOpen } = renderSite()
    fireEvent.click(within(screen.getByTestId('co-row-a2')).getByRole('button', { name: 'Put on job' }))
    expect(onPress.mock.calls[0]?.[1]).toEqual({ kind: 'put_on_job', label: 'Put on job' })
    fireEvent.click(within(screen.getByTestId('co-row-b1')).getByRole('button', { name: /Hose bibb/ }))
    expect(onOpen.mock.calls[0]?.[0]?.key).toBe('b1')
  })

  it('shows the rows and no amount to a reader who does not read the site’s money', () => {
    renderSite({ showMoney: false })
    expect(screen.queryByTestId('co-site-sum')).toBeNull()
    expect(screen.queryByTestId('co-list-sum')).toBeNull()
    expect(screen.getByTestId('co-list').textContent).not.toContain('$')
    expect(screen.getByTestId('co-row-a2')).toBeTruthy()
  })

  it('draws the GC desk’s change orders as a group under the rows, and hands its door’s address on (PR 6)', () => {
    const site = buildSiteChangeOrders({ members: MEMBERS, rows: ROWS, bidLabel: (b) => `B-${b.bid_number}`, jobLabel: (j) => `JP-${j.hcp_number}`, now: NOW })
    const gcDesk = siteGcDeskLines({
      members: MEMBERS,
      lines: gcDeskChangeOrderLines({ projects: [{ id: 'p-b', billing_job_id: 'job-b' }], rows: [{ id: 'g1', project_id: 'p-b', number: 2, description: 'Owner adds a dog wash station', status: 'sent', sent_on: '2026-12-05', answered_on: null, days: 6, price: 18400 }], money: true, now: NOW }),
      jobLabel: (j) => `JP-${j.hcp_number}`,
    })
    const onOpenGcDesk = vi.fn()
    renderWithProviders(<SiteChangeOrdersList site={site} showMoney onPress={vi.fn()} onOpen={vi.fn()} gcDesk={gcDesk} onOpenGcDesk={onOpenGcDesk} />)
    const row = screen.getByTestId('co-gc-row-gc:g1')
    expect(within(row).getByTestId('co-gc-row-lead').textContent).toBe('JP-2230 Bldg B')
    expect(screen.getByTestId('co-site-sum').textContent).not.toContain('18,400')
    fireEvent.click(within(row).getByRole('button', { name: 'Change order 2 on the GC desk' }))
    expect(onOpenGcDesk.mock.calls).toEqual([['/gc?changes=p-b']])
  })

  it('says where a change order on a job stands with its bill: the amber line takes it, and Bill it is on the row (PR 8)', () => {
    const onJob = row({ id: 'a1', estimate_number: 301, bid_id: 'bid-a', status: 'customer_accepted', total_cents: 215000, sent_at: '2026-11-11T16:00:00Z', acceptor_consented_at: '2026-11-26T15:00:00Z', job_ledger_id: 'job-a', change_order_fields: { description_of_change: 'Add a floor drain' } })
    const site = buildSiteChangeOrders({ members: MEMBERS, rows: [...ROWS, onJob], billing: { a1: { kind: 'open', lineCount: 2, openLineIds: ['l1', 'l2'] } }, bidLabel: (b) => `B-${b.bid_number}`, jobLabel: (j) => `JP-${j.hcp_number}`, now: NOW })
    const onPress = vi.fn()
    renderWithProviders(<SiteChangeOrdersList site={site} showMoney onPress={onPress} onOpen={vi.fn()} />)
    const sum = screen.getByTestId('co-site-sum')
    expect(sum.textContent).toContain('Signed, not billed yet (2)')
    expect(sum.textContent).not.toContain('not on the job yet')
    expect(sum.querySelectorAll('[data-warn="1"]')).toHaveLength(1)
    const line = screen.getByTestId('co-row-a1')
    expect(line.textContent).toContain('not billed yet')
    fireEvent.click(within(line).getByRole('button', { name: 'Bill it' }))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(onPress.mock.calls[0]![1]).toEqual({ kind: 'bill_it', label: 'Bill it' })
  })
})
