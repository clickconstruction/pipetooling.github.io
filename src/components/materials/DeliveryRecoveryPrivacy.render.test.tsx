// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders, SMOKE_AUTH_USER_ID } from '../../test/renderSmokeMocks'
import MaterialsDeliveriesTab from './MaterialsDeliveriesTab'

// Use the tab's real delivery and recovery readers. The recipient can read the arrival,
// but the order belongs to another buyer and is absent from purchase_orders.
const db = vi.hoisted(() => ({ page: vi.fn(), receipt: vi.fn(), rpc: vi.fn() }))
vi.mock('../../lib/supabase', () => ({
  supabase: {
    rpc: db.rpc,
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query, is: () => query, not: () => query, in: () => query,
        or: () => query, order: () => query, maybeSingle: db.receipt,
        range: () => db.page(table),
      }
      return query
    },
  },
}))
vi.mock('../../hooks/useAuth', async () => (await import('../../test/renderSmokeMocks')).useAuthModuleMock({ role: 'master_technician' }))
vi.mock('../../lib/materials/onSiteStore', () => ({ loadJob: vi.fn() }))
vi.mock('../tickets/TicketPress', () => ({ TicketPress: () => null }))

vi.mock('../../utils/dateUtils', async (original) => ({
  ...(await original<typeof import('../../utils/dateUtils')>()),
  todayYmdInAppTz: () => '2026-12-08',
}))

const privateName = 'North wing plumbing'
const receipt = {
  id: 'saved', job_id: 'job', by_user: SMOKE_AUTH_USER_ID, job: { job_name: 'Orchard Court' },
  source: 'order', answer: 'all', line_ids: ['line'], by_name: 'Lee', arrived_on: '2026-12-08', arrived_at: '2026-12-08T15:15:00Z',
  pending_inventory: privateName, landed_at: null,
}
const posted = { ...receipt, pending_inventory: null, landed_at: receipt.arrived_at, landed_lines: 2, landed_order: privateName }
const ok = (data: unknown) => ({ data, error: null })

async function openRecovery() {
  renderWithProviders(<MaterialsDeliveriesTab />)
  const retry = await screen.findByRole('button', { name: 'Retry inventory' })
  expect(db.rpc).not.toHaveBeenCalled()
  return retry
}

beforeEach(() => {
  const rows: Record<string, unknown[]> = {
    delivery_arrivals: [receipt],
    jobs_ledger: [{ id: 'job', bid_id: 'bid', job_name: 'Orchard Court', click_number: '', hcp_number: '', created_at: '2026-12-01' }],
    bid_procurement_items: [{
      id: 'line', bid_id: 'bid', label: 'Drain fittings', po_ref: '88', purchase_order_id: 'hidden',
      ordered_on: '2026-12-01', expected_on: receipt.arrived_on, delivered_on: receipt.arrived_on, sort_order: 0,
    }],
    purchase_orders: [],
  }
  db.page.mockImplementation(async (table: string) => ok(rows[table] ?? []))
  db.receipt.mockResolvedValue(ok(receipt))
})
afterEach(() => { cleanup(); vi.resetAllMocks() })

describe('delivery recovery without order access', () => {
  it('identifies the saved delivery by job and arrival time without the pending marker name', async () => {
    await openRecovery()
    expect((await screen.findByTestId('delivery-row')).textContent).toContain('Drain fittings')
    expect(screen.getByText(/Orchard Court · Delivery · Dec 8 · 9:15 am/)).toBeTruthy()
    expect(document.body.textContent).not.toContain(privateName)
  })

  it('keeps the retry available when neither reply confirms the post', async () => {
    db.rpc.mockResolvedValue(ok(null))
    fireEvent.click(await openRecovery())
    await screen.findByText(/could not confirm the inventory update/)
    expect(screen.getByRole('button', { name: 'Retry inventory' })).toBeTruthy()
    expect(document.body.textContent).not.toContain(privateName)
    expect(db.rpc.mock.calls).toEqual([['delivery_land_order', { p_arrival_id: 'saved' }]])
  })

  it.each([
    ['posted', '2 lines landed in Unsorted.'],
    ['already', 'This order landed in Unsorted with an earlier load.'],
    ['lost reply', '2 lines landed in Unsorted.'],
    ['completed before retry', '2 lines landed in Unsorted.'],
  ])('keeps the outcome private and never repeats the arrival: %s', async (path, message) => {
    if (path === 'completed before retry') db.receipt.mockResolvedValue(ok(posted))
    else if (path === 'lost reply') {
      db.receipt.mockResolvedValueOnce(ok(receipt)).mockResolvedValueOnce(ok(posted))
      db.rpc.mockResolvedValue(ok(null))
    } else {
      db.rpc.mockResolvedValue(ok({ landed: path === 'posted' ? 2 : 0, order: privateName, why: path === 'already' ? 'already' : null }))
    }
    fireEvent.click(await openRecovery())
    const result = await screen.findByTestId('arrival-landed')
    expect(result.textContent).toContain(message)
    expect(document.body.textContent).not.toContain(privateName)
    expect(screen.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
    expect(db.rpc.mock.calls).toEqual(path === 'completed before retry' ? [] : [['delivery_land_order', { p_arrival_id: 'saved' }]])
    expect(db.receipt).toHaveBeenCalledTimes(path === 'lost reply' ? 2 : 1)
  })
})
