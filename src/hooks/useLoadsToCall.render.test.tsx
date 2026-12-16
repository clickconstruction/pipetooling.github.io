// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import type { DeliveryLoad } from '../lib/materials/deliveriesByDay'
import type { LoadsToCallIo } from '../lib/needsYou/loadsToCallIo'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { useLoadsToCall } from './useLoadsToCall'

const TODAY = '2026-12-08'
const late: DeliveryLoad = { id: 'late', source: 'wait', title: 'ZZ Test water heaters', job: 'ZZ Test job', jobId: 'j1', projectId: null, lineIds: [], from: 'ZZ Test Supply', orderedOn: '2026-12-01', expectedOn: '2026-12-05', shippedOn: null, arrival: null, holds: [], rep: null }

describe('useLoadsToCall (punch list #502)', () => {
  it('asks first whether anything is due, and reads no list when nothing is', async () => {
    const io: LoadsToCallIo = { anyDue: vi.fn(async () => false), loads: vi.fn(async () => [late]) }
    const { result } = renderHook(() => useLoadsToCall(true, io, TODAY))
    await waitFor(() => expect(result.current.toCall).toEqual({ rows: [], holding: 0 }))
    expect(io.loads).not.toHaveBeenCalled()
  })

  it('reads the list when something is due and counts what needs a call', async () => {
    const io: LoadsToCallIo = { anyDue: vi.fn(async () => true), loads: vi.fn(async () => [late]) }
    const { result } = renderHook(() => useLoadsToCall(true, io, TODAY))
    await waitFor(() => expect(result.current.toCall?.rows.length).toBe(1))
    expect(result.current.toCall?.rows[0]?.title).toBe('ZZ Test water heaters')
  })

  it('reads nothing for a role the line is not for, and says nothing when the read fails', async () => {
    const off: LoadsToCallIo = { anyDue: vi.fn(async () => true), loads: vi.fn(async () => [late]) }
    const { result } = renderHook(() => useLoadsToCall(false, off, TODAY))
    expect(result.current.toCall).toBeNull()
    expect(off.anyDue).not.toHaveBeenCalled()
    const failing: LoadsToCallIo = { anyDue: vi.fn(async () => { throw new Error('lost') }), loads: vi.fn(async () => []) }
    const second = renderHook(() => useLoadsToCall(true, failing, TODAY))
    await waitFor(() => expect(failing.anyDue).toHaveBeenCalled())
    expect(second.result.current.toCall).toBeNull()
  })
})
