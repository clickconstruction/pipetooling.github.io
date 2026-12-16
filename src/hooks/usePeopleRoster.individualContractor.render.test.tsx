// @vitest-environment jsdom
/**
 * The roster's Edit window and the **Individual contractor** tick (punch list #457, call A): the roster reads the
 * column, the window opens on what the file holds, and a save names the column only when the tick changed. Every name
 * here is made up.
 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { MutableRefObject } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({
  updates: [] as Array<{ table: string; patch: Record<string, unknown> }>,
  selects: [] as Array<{ table: string; cols: string }>,
  people: [] as Array<Record<string, unknown>>,
}))

vi.mock('../lib/supabase', () => {
  const chain = (rows: unknown[]) => {
    const b: Record<string, unknown> = {}
    for (const m of ['eq', 'is', 'not', 'neq', 'order', 'in', 'limit']) b[m] = () => b
    b.single = () => Promise.resolve({ data: { role: 'dev' }, error: null })
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok)
    return b
  }
  return {
    supabase: {
      from: (table: string) => ({
        select: (cols: string) => {
          calls.selects.push({ table, cols })
          // The roster's own read hands back the people. The duplicate-name check reads names alone and finds none.
          return chain(table === 'people' && cols.includes('kind') ? calls.people : [])
        },
        update: (patch: Record<string, unknown>) => {
          calls.updates.push({ table, patch })
          return chain([])
        },
      }),
    },
  }
})
vi.mock('../lib/people/fetchActiveUsers', () => ({ fetchActiveUsers: async () => ({ data: [], error: null }) }))
vi.mock('../lib/cascadePersonName', () => ({ cascadePersonNameInPayTables: async () => {} }))

import { usePeopleRoster, type UsePeopleRosterDeps } from './usePeopleRoster'

const person = (over: Record<string, unknown>) => ({ id: 'p1', master_user_id: 'u1', kind: 'sub', name: 'ZZ Test sub', email: null, phone: null, notes: null, account_user_id: null, end_date: null, individual_contractor: false, ...over })
const deps = { current: { setLoading: () => {}, setError: vi.fn(), setAuthUserRole: () => {}, isDev: true, authUserRole: 'dev' } } as MutableRefObject<UsePeopleRosterDeps>
const submit = { preventDefault() {} } as never

async function openRoster(rows: Array<Record<string, unknown>>) {
  calls.people.length = 0
  calls.people.push(...rows)
  const hook = renderHook(() => usePeopleRoster('u1', deps))
  await waitFor(() => expect(hook.result.current.people).toHaveLength(rows.length))
  return hook.result
}

beforeEach(() => {
  calls.updates.length = 0
  calls.selects.length = 0
})
afterEach(cleanup)

describe('the roster and the Individual contractor tick', () => {
  it('reads the column with the roster, live and archived', async () => {
    const roster = await openRoster([person({})])
    await act(async () => {
      await roster.current.loadArchivedPeople(true)
    })
    const reads = calls.selects.filter((s) => s.table === 'people' && s.cols.includes('kind'))
    expect(reads.length).toBeGreaterThanOrEqual(2)
    for (const read of reads) expect(read.cols).toContain('individual_contractor')
  })

  it('Edit opens with the tick off on a file that never held it, and a save with it ticked writes it', async () => {
    const roster = await openRoster([person({})])
    act(() => roster.current.openEdit(roster.current.people[0]!))
    expect(roster.current.individualContractor).toBe(false)
    act(() => roster.current.setIndividualContractor(true))
    await act(async () => {
      await roster.current.handleSave(submit)
    })
    expect(calls.updates).toHaveLength(1)
    expect(calls.updates[0]!.table).toBe('people')
    expect(calls.updates[0]!.patch).toEqual({ kind: 'sub', name: 'ZZ Test sub', email: null, phone: null, notes: null, individual_contractor: true })
    expect(roster.current.people[0]!.individual_contractor).toBe(true)
  })

  it('Edit opens with the tick on where the file holds it, and unticking writes it off', async () => {
    const roster = await openRoster([person({ individual_contractor: true })])
    act(() => roster.current.openEdit(roster.current.people[0]!))
    expect(roster.current.individualContractor).toBe(true)
    act(() => roster.current.setIndividualContractor(false))
    await act(async () => {
      await roster.current.handleSave(submit)
    })
    expect(calls.updates[0]!.patch).toMatchObject({ individual_contractor: false })
    expect(roster.current.people[0]!.individual_contractor).toBe(false)
  })

  it('a save that leaves the tick alone writes what it always wrote, with no word of the column', async () => {
    const roster = await openRoster([person({ individual_contractor: true })])
    act(() => roster.current.openEdit(roster.current.people[0]!))
    act(() => roster.current.setPhone('555-0100'))
    await act(async () => {
      await roster.current.handleSave(submit)
    })
    expect(calls.updates[0]!.patch).toEqual({ kind: 'sub', name: 'ZZ Test sub', email: null, phone: '555-0100', notes: null })
    expect(roster.current.people[0]!.individual_contractor).toBe(true)
  })

  it('a save of a file that is not a sub’s never names the column', async () => {
    const roster = await openRoster([person({ kind: 'helper', name: 'ZZ Test helper' })])
    act(() => roster.current.openEdit(roster.current.people[0]!))
    expect(roster.current.individualContractor).toBe(false)
    await act(async () => {
      await roster.current.handleSave(submit)
    })
    expect(calls.updates[0]!.patch).toEqual({ kind: 'helper', name: 'ZZ Test helper', email: null, phone: null, notes: null })
  })

  it('Add to roster opens with the tick off', async () => {
    const roster = await openRoster([person({ individual_contractor: true })])
    act(() => roster.current.openEdit(roster.current.people[0]!))
    act(() => roster.current.openAdd('sub'))
    expect(roster.current.individualContractor).toBe(false)
  })
})
