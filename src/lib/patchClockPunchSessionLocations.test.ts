/**
 * The clock-in place with its accuracy (punch list #504, PR 2): the phone's error is saved beside the place, the
 * place is still saved when the database does not know the accuracy column yet, and the saved place is said to the
 * clock-in question. Made-up points.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { subscribeClockInPlace, type ClockInPlace } from './clock/clockInPlaceBus'

const punch = vi.hoisted(() => ({ value: null as null | { lat: number; lng: number; source: 'gps' | 'ip'; accuracyMeters?: number | null }, opts: [] as unknown[] }))
vi.mock('./resolveClockPunchCoordinates', () => ({
  resolveClockPunchCoordinates: vi.fn((_db: unknown, opts: unknown) => {
    punch.opts.push(opts)
    return Promise.resolve(punch.value)
  }),
}))

import { scheduleArrivedLocationPatch, scheduleClockInLocationPatch, scheduleClockOutLocationPatch, scheduleUpdateFocusLocationPatches } from './patchClockPunchSessionLocations'

type Update = { values: Record<string, unknown>; id: string }
function fakeDb(refuse: (values: Record<string, unknown>) => { code: string; message: string } | null = () => null) {
  const updates: Update[] = []
  const db = {
    from: () => ({
      update: (values: Record<string, unknown>) => ({
        eq: (_col: string, id: string) => {
          updates.push({ values, id })
          return Promise.resolve({ data: null, error: refuse(values) })
        },
      }),
    }),
  }
  return { db: db as unknown as SupabaseClient, updates }
}

const NO_COLUMN = { code: 'PGRST204', message: "Could not find the 'clock_in_accuracy_m' column of 'clock_sessions' in the schema cache" }

function heard() {
  const places: ClockInPlace[] = []
  const stop = subscribeClockInPlace((p) => places.push(p))
  return { places, stop }
}

afterEach(() => {
  punch.value = null
  punch.opts = []
})

describe('the clock-in place', () => {
  it('asks the phone for its best place, saves the accuracy beside it, and says the place', async () => {
    punch.value = { lat: 35.058, lng: -76.6, source: 'gps', accuracyMeters: 18.26 }
    const { db, updates } = fakeDb()
    const { places, stop } = heard()
    scheduleClockInLocationPatch(db, 'sess-1')
    await vi.waitFor(() => expect(places).toHaveLength(1))
    stop()
    expect(punch.opts).toEqual([{ best: true }])
    expect(updates).toEqual([{ id: 'sess-1', values: { clock_in_lat: 35.058, clock_in_lng: -76.6, clock_in_location_source: 'gps', clock_in_accuracy_m: 18.3 } }])
    expect(places[0]).toEqual({ sessionId: 'sess-1', lat: 35.058, lng: -76.6, source: 'gps', accuracyMeters: 18.3 })
  })

  it('still saves the place when the database does not know the accuracy column yet', async () => {
    punch.value = { lat: 35.058, lng: -76.6, source: 'gps', accuracyMeters: 18 }
    const { db, updates } = fakeDb((values) => ('clock_in_accuracy_m' in values ? NO_COLUMN : null))
    const { places, stop } = heard()
    scheduleClockInLocationPatch(db, 'sess-1')
    await vi.waitFor(() => expect(places).toHaveLength(1))
    stop()
    expect(updates.map((u) => Object.keys(u.values))).toEqual([
      ['clock_in_lat', 'clock_in_lng', 'clock_in_location_source', 'clock_in_accuracy_m'],
      ['clock_in_lat', 'clock_in_lng', 'clock_in_location_source'],
    ])
  })

  it('says nothing and writes nothing when the phone and the network gave no place', async () => {
    const { db, updates } = fakeDb()
    const { places, stop } = heard()
    scheduleClockInLocationPatch(db, 'sess-1')
    await new Promise((r) => setTimeout(r, 0))
    stop()
    expect(updates).toEqual([])
    expect(places).toEqual([])
  })

  it('keeps a guessed place with no accuracy', async () => {
    punch.value = { lat: 35.2, lng: -76.9, source: 'ip' }
    const { db, updates } = fakeDb()
    const { places, stop } = heard()
    scheduleClockInLocationPatch(db, 'sess-1')
    await vi.waitFor(() => expect(places).toHaveLength(1))
    stop()
    expect(updates[0]?.values.clock_in_accuracy_m).toBeNull()
    expect(places[0]?.source).toBe('ip')
  })
})

describe('the other presses', () => {
  it('says the new session’s place on a change of job, and leaves the clock out as it was', async () => {
    punch.value = { lat: 35.058, lng: -76.6, source: 'gps', accuracyMeters: 9 }
    const { db, updates } = fakeDb()
    const { places, stop } = heard()
    scheduleUpdateFocusLocationPatches(db, 'sess-old', 'sess-new')
    await vi.waitFor(() => expect(places).toHaveLength(1))
    stop()
    expect(places[0]?.sessionId).toBe('sess-new')
    expect(updates.find((u) => u.id === 'sess-old')?.values).toEqual({ clock_out_lat: 35.058, clock_out_lng: -76.6, clock_out_location_source: 'gps' })
    expect(updates.find((u) => u.id === 'sess-new')?.values.clock_in_accuracy_m).toBe(9)
  })

  it('keeps the accuracy of the I’m here place, and asks nothing about it', async () => {
    punch.value = { lat: 35.001, lng: -76.6, source: 'gps', accuracyMeters: 12 }
    const { db, updates } = fakeDb()
    const { places, stop } = heard()
    scheduleArrivedLocationPatch(db, 'sess-1')
    await vi.waitFor(() => expect(updates).toHaveLength(1))
    stop()
    expect(updates[0]?.values).toEqual({ arrived_lat: 35.001, arrived_lng: -76.6, arrived_location_source: 'gps', arrived_accuracy_m: 12 })
    expect(places).toEqual([])
  })

  it('asks for a quick place at clock out, as before', async () => {
    punch.value = { lat: 35.001, lng: -76.6, source: 'gps', accuracyMeters: 12 }
    const { db, updates } = fakeDb()
    scheduleClockOutLocationPatch(db, 'sess-1')
    await vi.waitFor(() => expect(updates).toHaveLength(1))
    expect(punch.opts).toEqual([undefined])
    expect(updates[0]?.values).toEqual({ clock_out_lat: 35.001, clock_out_lng: -76.6, clock_out_location_source: 'gps' })
  })
})
