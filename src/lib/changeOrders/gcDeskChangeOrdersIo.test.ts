import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The read of the GC desk's change orders on a set of jobs (punch list #491, PR 6), against a client that answers
 * like PostgREST. The GC projects that bill the jobs are read first. With none the change orders are never asked
 * for. The money team reads the table with its price. The rest of the office reads the view with no money in it.
 */
type Step = { name: string; args: unknown[] }
type Call = { table: string; steps: Step[] }
type Answer = { data: unknown[] | null; error: { message: string; code?: string } | null }

const state: { calls: Call[]; answer: (call: Call) => Answer } = { calls: [], answer: () => ({ data: [], error: null }) }

vi.mock('../supabase', () => {
  const builder = (call: Call) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'limit']) {
      b[m] = (...args: unknown[]) => {
        call.steps.push({ name: m, args })
        return b
      }
    }
    b.then = (ok: (v: Answer) => unknown, err?: (e: unknown) => unknown) =>
      Promise.resolve()
        .then(() => state.answer(call))
        .then(ok, err)
    return b
  }
  return {
    supabase: {
      from: (table: string) => {
        const call: Call = { table, steps: [] }
        state.calls.push(call)
        return builder(call)
      },
    },
  }
})

import { GC_DESK_MONEY_COLUMNS, GC_DESK_OFFICE_COLUMNS, readGcDeskChangeOrders } from './gcDeskChangeOrdersIo'

const step = (call: Call, name: string) => call.steps.filter((s) => s.name === name).map((s) => s.args)
const PROJECT = { id: 'p-a', billing_job_id: 'job-a' }
/** The row as the table hands it: a GC project's key is `project_id`. */
const PROJECT_ROW = { project_id: 'p-a', billing_job_id: 'job-a' }
const ORDER = { id: 'co-1', project_id: 'p-a', number: 1, description: 'Owner adds a dog wash station', status: 'sent', sent_on: '2026-12-05', answered_on: null, days: 6 }

beforeEach(() => {
  state.calls = []
  state.answer = () => ({ data: [], error: null })
})

describe('readGcDeskChangeOrders', () => {
  it('asks for nothing with no job', async () => {
    expect(await readGcDeskChangeOrders([], true)).toEqual({ projects: [], rows: [], error: null })
    expect(state.calls).toEqual([])
  })

  it('reads the GC projects that bill the jobs, and stops there when none does', async () => {
    expect(await readGcDeskChangeOrders(['job-a', 'job-a', 'job-b'], true)).toEqual({ projects: [], rows: [], error: null })
    expect(state.calls.map((c) => c.table)).toEqual(['gc_projects'])
    expect(step(state.calls[0]!, 'in')).toEqual([['billing_job_id', ['job-a', 'job-b']]])
  })

  it('reads the table with its price for the money team', async () => {
    state.answer = (call) => (call.table === 'gc_projects' ? { data: [PROJECT_ROW], error: null } : { data: [{ ...ORDER, price: 18400 }], error: null })
    const got = await readGcDeskChangeOrders(['job-a'], true)
    expect(state.calls.map((c) => c.table)).toEqual(['gc_projects', 'gc_change_orders'])
    expect(step(state.calls[0]!, 'select')).toEqual([['project_id, billing_job_id']])
    expect(step(state.calls[1]!, 'select')).toEqual([[GC_DESK_MONEY_COLUMNS]])
    expect(step(state.calls[1]!, 'in')).toEqual([['project_id', ['p-a']]])
    expect(got).toEqual({ projects: [PROJECT], rows: [{ ...ORDER, price: 18400 }], error: null })
  })

  it('reads the view with no money in it for the rest of the office', async () => {
    state.answer = (call) => (call.table === 'gc_projects' ? { data: [PROJECT_ROW], error: null } : { data: [ORDER], error: null })
    const got = await readGcDeskChangeOrders(['job-a'], false)
    expect(state.calls.map((c) => c.table)).toEqual(['gc_projects', 'gc_change_orders_office'])
    expect(step(state.calls[1]!, 'select')).toEqual([[GC_DESK_OFFICE_COLUMNS]])
    expect(GC_DESK_OFFICE_COLUMNS).not.toMatch(/price|cost|pct_done/)
    expect(got.rows).toEqual([ORDER])
  })

  it('hands back no row and the reason when a read fails, and never throws', async () => {
    state.answer = (call) => (call.table === 'gc_projects' ? { data: [PROJECT_ROW], error: null } : { data: null, error: { message: 'permission denied for table gc_change_orders', code: '42501' } })
    const got = await readGcDeskChangeOrders(['job-a'], true)
    expect(got.projects).toEqual([])
    expect(got.rows).toEqual([])
    expect(got.error).toBe("You don't have access to this owner change order list.")
  })
})
