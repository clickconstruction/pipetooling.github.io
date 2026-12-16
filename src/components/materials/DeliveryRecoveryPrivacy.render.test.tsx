// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders, SMOKE_AUTH_USER_ID } from '../../test/renderSmokeMocks'
import { supabaseDeliveryArrivalIo } from '../../lib/materials/deliveryArrivalIo'
import { loadJob } from '../../lib/materials/onSiteStore'
import { DeliveryInventory, DeliveryRecovery } from './DeliveryInventory'
import { inventoryChanged, refresh } from '../../lib/materials/deliveryInventoryUpdate'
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
const viewer = vi.hoisted(() => ({ id: '', role: '' }))
vi.mock('../../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../../test/renderSmokeMocks')
  const current = () => makeUseAuthValue({ role: viewer.role, user: { id: viewer.id } })
  return { useAuth: current, useOptionalAuth: current }
})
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

function mockLoads(failOrderLookup = false, purchaseOrderId: string | null = 'hidden') {
  const rows: Record<string, unknown[]> = {
    delivery_arrivals: [receipt],
    jobs_ledger: [{ id: 'job', bid_id: 'bid', job_name: 'Orchard Court', click_number: '', hcp_number: '', created_at: '2026-12-01' }],
    bid_procurement_items: [{
      id: 'line', bid_id: 'bid', label: 'Drain fittings', po_ref: '88', purchase_order_id: purchaseOrderId,
      ordered_on: '2026-12-01', expected_on: receipt.arrived_on, delivered_on: receipt.arrived_on, sort_order: 0,
    }],
    purchase_orders: [],
  }
  db.page.mockImplementation(async (table: string) => {
    if (failOrderLookup && table === 'purchase_orders') return { data: null, error: { code: '42501', message: 'Not allowed' }, status: 403 }
    return ok(rows[table] ?? [])
  })
  db.receipt.mockResolvedValue(ok(receipt))
  return rows
}
beforeEach(() => {
  viewer.id = SMOKE_AUTH_USER_ID
  viewer.role = 'master_technician'
  mockLoads()
})
afterEach(() => { cleanup(); vi.resetAllMocks() })

describe('delivery recovery without order access', () => {
  it.each(['viewer', 'role'])('clears the previous linked name when the %s changes on an open tab', async change => {
    const rows = mockLoads()
    rows.purchase_orders = [{ id: 'hidden', name: 'Office order' }]
    const view = renderWithProviders(<MaterialsDeliveriesTab />)
    await screen.findByText(/Office order/)
    rows.purchase_orders = []
    if (change === 'viewer') viewer.id = 'another-viewer'
    else viewer.role = 'estimator'
    view.rerender(<MaterialsDeliveriesTab />)
    expect(document.body.textContent).not.toContain('Office order')
    await screen.findByText(/Linked order unavailable/)
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('hides a previously readable name while a refresh waits and when a receipt fails to load', async () => {
    const rows = mockLoads()
    rows.purchase_orders = [{ id: 'hidden', name: 'Office order' }]
    renderWithProviders(<MaterialsDeliveriesTab />)
    await screen.findByText(/Office order/)
    let finish!: () => void
    const wait = new Promise<void>(resolve => { finish = resolve })
    db.page.mockImplementation(async (table: string) => {
      if (table === 'delivery_arrivals') {
        await wait
        return { data: null, error: { code: '42501', message: 'Not allowed' }, status: 403 }
      }
      return ok(rows[table] ?? [])
    })
    act(() => { refresh() })
    expect(document.body.textContent).not.toContain('Office order')
    expect(screen.getByText('Drain fittings')).toBeTruthy()
    await act(async () => { finish() })
    await screen.findByText('Could not read the linked order')
    expect(document.body.textContent).not.toContain('Office order')
    expect(screen.getByText('Drain fittings')).toBeTruthy()
    mockLoads()
    act(() => { refresh() })
    await screen.findByText(/Linked order unavailable/)
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('identifies the saved delivery by job and arrival time without the pending marker name', async () => {
    await openRecovery()
    expect((await screen.findByTestId('delivery-row')).textContent).toContain('Drain fittings')
    expect(screen.getByTestId('delivery-order').textContent).toContain('Linked order unavailable · Supplier ref 88')
    expect(screen.getByText(/Orchard Court · Delivery · Dec 8 · 9:15 am/)).toBeTruthy()
    expect(document.body.textContent).not.toContain(privateName)
  })

  it('keeps the load and retry private through a failed order lookup and a successful posting', async () => {
    const rows = mockLoads(true)
    db.rpc.mockImplementationOnce(async () => {
      rows.delivery_arrivals = [posted]
      return ok({ landed: 2, order: privateName, why: null })
    })
    const retry = await openRecovery()
    await screen.findByText('Inventory update pending for this receipt.')
    expect(screen.getByTestId('delivery-order').textContent).toContain('Could not read the linked order · Supplier ref 88')
    expect(document.body.textContent).not.toContain(privateName)
    fireEvent.click(retry)
    await screen.findByText('This receipt posted the whole order to Unsorted.')
    expect(screen.getByTestId('delivery-row').textContent).toContain('Drain fittings')
    expect(screen.getByTestId('arrival-landed').textContent).toContain('2 lines landed in Unsorted.')
    expect(document.body.textContent).not.toContain(privateName)
    expect(db.rpc.mock.calls).toEqual([['delivery_land_order', { p_arrival_id: 'saved' }]])
  })

  it.each([
    ['hidden', 'Linked order unavailable · Supplier ref 88'],
    [null, 'Supplier ref 88'],
  ] as const)('drops a stale pending note when the post succeeds but the list refresh fails (order id %s)', async (id, label) => {
    const rows = mockLoads(false, id)
    const retry = await openRecovery()
    await screen.findByText('Inventory update pending for this receipt.')
    let finish!: () => void
    const wait = new Promise<void>(resolve => { finish = resolve })
    db.rpc.mockResolvedValue(ok({ landed: 2, order: privateName, why: null }))
    db.page.mockImplementation(async (table: string) => {
      if (table === 'delivery_arrivals') {
        await wait
        return { data: null, error: { code: '42501', message: 'Not allowed' }, status: 403 }
      }
      return ok(rows[table] ?? [])
    })
    fireEvent.click(retry)
    expect((await screen.findByTestId('arrival-landed')).textContent).toContain('2 lines landed in Unsorted.')
    expect.soft(screen.getByTestId('delivery-order').textContent).toBe(label)
    await act(async () => { finish() })
    await screen.findByTestId('error-door-button')
    expect(screen.getByTestId('delivery-order').textContent).toBe(label)
    expect(document.body.textContent).not.toContain(privateName)
    expect(screen.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
    rows.delivery_arrivals = [posted]
    db.page.mockImplementation(async (table: string) => ok(rows[table] ?? []))
    act(() => { refresh() })
    await screen.findByText('This receipt posted the whole order to Unsorted.')
    expect(document.body.textContent).not.toContain(privateName)
    expect(db.rpc.mock.calls).toEqual([['delivery_land_order', { p_arrival_id: 'saved' }]])
  })

  it('keeps keyboard focus through an uncertain retry, then focuses the receipt completed elsewhere', async () => {
    const rows = mockLoads()
    let finish!: () => void
    const wait = new Promise<void>(resolve => { finish = resolve })
    db.rpc.mockImplementationOnce(async () => { await wait; return ok(null) })
    const retry = await openRecovery()
    retry.focus()
    fireEvent.click(retry, { detail: 0 })
    fireEvent.click(retry, { detail: 0 })
    expect(document.activeElement).toBe(retry)
    expect(retry.getAttribute('aria-disabled')).toBe('true')
    await act(async () => { finish() })
    await screen.findByText(/could not confirm the inventory update/)
    expect(screen.getByRole('button', { name: 'Retry inventory' })).toBe(retry)
    expect(document.activeElement).toBe(retry)
    expect(retry.getAttribute('aria-disabled')).not.toBe('true')

    // Another device finished this receipt. The next press must only check it.
    rows.delivery_arrivals = [posted]
    db.receipt.mockResolvedValue(ok(posted))
    fireEvent.click(retry, { detail: 0 })
    const status = await screen.findByTestId('arrival-landed')
    expect(document.activeElement).toBe(status)
    expect(status.textContent).toContain('2 lines landed in Unsorted.')
    expect(screen.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
    expect(db.receipt).toHaveBeenCalledTimes(3)
    expect(db.rpc.mock.calls).toEqual([['delivery_land_order', { p_arrival_id: 'saved' }]])
    expect(document.body.textContent).not.toContain(privateName)
  })

  it('focuses the refusal when the focused retry is no longer available', async () => {
    db.receipt.mockResolvedValue(ok(null))
    const retry = await openRecovery()
    retry.focus()
    fireEvent.click(retry)
    const error = await screen.findByText(/No open inventory update/)
    expect(document.activeElement).toBe(error)
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('leaves focus on another control when the receipt check finishes late', async () => {
    let finish!: () => void
    const wait = new Promise<void>(resolve => { finish = resolve })
    db.receipt.mockImplementationOnce(async () => { await wait; return ok(posted) })
    renderWithProviders(<><MaterialsDeliveriesTab /><button type="button">Next section</button></>)
    const retry = await screen.findByRole('button', { name: 'Retry inventory' })
    retry.focus()
    fireEvent.click(retry)
    const other = screen.getByRole('button', { name: 'Next section' })
    other.focus()
    await act(async () => { finish() })
    await screen.findByTestId('arrival-landed')
    expect(document.activeElement).toBe(other)
    expect(db.rpc).not.toHaveBeenCalled()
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

function pause() {
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  return { release, wait }
}

describe('manual inventory retry lifecycle', () => {
  it.each([
    ['stay', receipt],
    ['viewer', receipt],
    ['role', receipt],
    ['leave', receipt],
    ['reopen', receipt],
    ['viewer after completion', posted],
    ['viewer without receipt', null],
  ] as const)('only the current view may act on a delayed receipt (%s)', async (change, reply) => {
    const rows = mockLoads()
    rows.purchase_orders = [{ id: 'hidden', name: 'Previous order' }]
    const check = pause()
    db.receipt.mockImplementationOnce(async () => { await check.wait; return ok(reply) })
    db.rpc.mockResolvedValue(ok({ landed: 2, order: privateName, why: null }))
    const content = (open = true) => <>{open && <MaterialsDeliveriesTab />}<button type="button">Next section</button></>
    const view = renderWithProviders(content())
    await screen.findByText(/Previous order/)
    const retry = await screen.findByRole('button', { name: 'Retry inventory' })
    retry.focus()
    act(() => { retry.click(); retry.click() })
    expect(db.receipt).toHaveBeenCalledTimes(1)
    expect(db.rpc).not.toHaveBeenCalled()

    if (change !== 'stay') {
      if (change === 'leave' || change === 'reopen') view.rerender(content(false))
      if (change === 'role') viewer.role = 'estimator'
      if (change.startsWith('viewer')) viewer.id = 'another-viewer'
      rows.purchase_orders = []
      rows.delivery_arrivals = []
      if (change !== 'leave') view.rerender(content())
      expect(retry.isConnected).toBe(false)
    } else {
      view.rerender(content())
      expect(document.activeElement).toBe(retry)
    }
    const next = screen.getByRole('button', { name: 'Next section' })
    next.focus()
    await act(async () => { check.release() })
    expect(document.activeElement).toBe(next)
    expect(document.body.textContent).not.toContain(privateName)
    expect(db.receipt).toHaveBeenCalledTimes(1)
    if (change === 'stay') {
      expect(db.rpc.mock.calls).toEqual([['delivery_land_order', { p_arrival_id: 'saved' }]])
      expect(loadJob).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('arrival-landed')).toBeTruthy()
    } else {
      expect(document.body.textContent).not.toContain('Previous order')
      expect(screen.queryByTestId('arrival-landed')).toBeNull()
      expect(screen.queryByTestId('arrival-land-error')).toBeNull()
      expect(db.rpc).not.toHaveBeenCalled()
      expect(loadJob).not.toHaveBeenCalled()
    }
  })

  it.each(['viewer', 'job'])('removes old retry controls while the next %s list loads', async change => {
    const io = supabaseDeliveryArrivalIo
    const view = renderWithProviders(<DeliveryRecovery io={io} userId={viewer.id} jobId="job" />)
    const retry = await screen.findByRole('button', { name: 'Retry inventory' })
    const list = pause()
    db.page.mockImplementationOnce(async () => { await list.wait; return ok([]) })
    view.rerender(<DeliveryRecovery io={io} userId={change === 'viewer' ? 'another-viewer' : viewer.id}
      jobId={change === 'job' ? 'other-job' : 'job'} />)
    expect(retry.isConnected).toBe(false)
    expect(document.body.textContent).not.toContain('Orchard Court')
    await act(async () => { list.release() })
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it.each(['success', 'lost reply'])('ignores a late post after the sheet closes (%s)', async outcome => {
    const landed = vi.fn()
    const settled = vi.fn()
    const changed = vi.fn()
    const post = pause()
    db.rpc.mockImplementationOnce(async () => {
      await post.wait
      return ok(outcome === 'success' ? { landed: 2, order: privateName, why: null } : null)
    })
    const view = renderWithProviders(<DeliveryInventory io={supabaseDeliveryArrivalIo} jobId="job" arrivalId="saved"
      first={Promise.resolve({ message: 'Check this delivery', retry: true })} onLanded={landed} onSettled={settled} />)
    const retry = await screen.findByRole('button', { name: 'Retry inventory' })
    inventoryChanged.addEventListener('refresh', changed)
    try {
      await act(async () => { retry.click(); retry.click() })
      expect(db.rpc).toHaveBeenCalledTimes(1)
      view.unmount()
      await act(async () => { post.release() })
      expect(db.receipt).toHaveBeenCalledTimes(1)
      expect(db.rpc).toHaveBeenCalledTimes(1)
      expect(landed).not.toHaveBeenCalled()
      expect(settled).not.toHaveBeenCalled()
      expect(changed).not.toHaveBeenCalled()
    } finally {
      inventoryChanged.removeEventListener('refresh', changed)
    }
  })
})
