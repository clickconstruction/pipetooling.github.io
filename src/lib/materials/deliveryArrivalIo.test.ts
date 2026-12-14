import { afterEach, describe, expect, it, vi } from 'vitest'
import { supabaseDeliveryArrivalIo as io } from './deliveryArrivalIo'

const db = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }))
vi.mock('../supabase', () => {
  const query = {
    select: () => query, eq: () => query, order: () => query, is: () => query, not: () => query,
    range: db.read, maybeSingle: db.read,
  }
  return { supabase: { from: () => query, rpc: db.write } }
})

afterEach(() => vi.clearAllMocks())

describe('delivery recovery during rollout', () => {
  it.each(['42703', 'PGRST204'])('keeps the original arrival path on a client ahead of its schema (%s)', async (code) => {
    db.read.mockResolvedValue({ data: null, error: { code, message: 'column delivery_arrivals.pending_inventory does not exist' } })
    expect(await io.pending!('me', 'job')).toEqual([])
    expect(await io.receipt!('a')).toEqual({ landed: 0, order: null, why: 'unconfirmed' })
    db.write.mockResolvedValue({ data: { landed: 2, order: 'PO-12', why: null }, error: null })
    expect(await io.land('a')).toEqual({ landed: 2, order: 'PO-12', why: null })
    expect(db.write.mock.calls).toEqual([['delivery_land_order', { p_arrival_id: 'a' }]])
  })

  it('does not swallow other read failures', async () => {
    db.read.mockResolvedValue({ data: null, error: { code: '42501', message: 'Access refused' } })
    await expect(io.pending!('me')).rejects.toThrow()
    await expect(io.receipt!('a')).rejects.toThrow()
    expect(db.write).not.toHaveBeenCalled()
  })

  it('distinguishes a pending marker, a historical receipt and a completed post', async () => {
    db.read.mockResolvedValueOnce({ data: { pending_inventory: 'PO-12', landed_at: null }, error: null })
      .mockResolvedValueOnce({ data: { pending_inventory: null, landed_at: null }, error: null })
      .mockResolvedValueOnce({ data: { pending_inventory: null, landed_at: '2026-12-01', landed_lines: 3, landed_order: 'PO-12' }, error: null })
    expect(await io.receipt!('a')).toBeNull()
    expect(await io.receipt!('b')).toMatchObject({ why: 'unconfirmed' })
    expect(await io.receipt!('c')).toEqual({ landed: 3, order: 'PO-12', why: null })
    expect(db.write).not.toHaveBeenCalled()
  })
})
