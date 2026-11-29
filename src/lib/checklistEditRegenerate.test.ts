import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * An edit's day rows (finding 505). A task with no day row gets one made on Save, with the task's people on it. The
 * write of those people threw its answer away, so a new day row could land with nobody on it and the edit read as
 * saved. It is also the door New task names when it is half sent (finding 488), so its answer matters twice.
 */
const calls = vi.hoisted(() => ({ refusePeople: false, wrote: [] as string[] }))
vi.mock('./supabase', () => {
  function makeBuilder(table: string) {
    let op = 'select'
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in']) builder[m] = () => builder
    for (const m of ['insert', 'update', 'delete', 'upsert']) {
      builder[m] = () => {
        op = m
        calls.wrote.push(`${table}.${m}`)
        return builder
      }
    }
    builder.single = () => Promise.resolve({ data: { id: 'day-1' }, error: null })
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) =>
      Promise.resolve(
        table === 'checklist_instance_assignees' && op === 'insert' && calls.refusePeople
          ? // A result's error is a plain object, never an Error.
            { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } }
          : { data: [], error: null },
      ).then(f, r)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table) } }
})

import { applyEditRegeneration } from './checklistEditRegenerate'

const ONCE = { repeat_type: 'once', repeat_days_of_week: null, start_date: '2031-03-17', repeat_end_date: null } as const

afterEach(() => {
  calls.refusePeople = false
  calls.wrote.length = 0
})

describe('applyEditRegeneration, a day row made for a task that has none (finding 505)', () => {
  it('control: makes the day row and puts the people on it', async () => {
    expect(await applyEditRegeneration('task-1', ONCE, ['theo'])).toEqual({ ok: true })
    expect(calls.wrote).toEqual(['checklist_instances.upsert', 'checklist_instance_assignees.insert'])
  })

  it('people who could not be put on the new day row fail the save with the server’s reason', async () => {
    calls.refusePeople = true
    expect(await applyEditRegeneration('task-1', ONCE, ['theo'])).toEqual({ ok: false, error: 'new row violates row-level security policy' })
  })
})
