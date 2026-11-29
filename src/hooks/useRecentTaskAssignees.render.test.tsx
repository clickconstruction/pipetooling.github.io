// @vitest-environment jsdom
/**
 * The faces under *For* in a task window (finding 542). On a phone, the open right after a send showed *Me* and the
 * person just picked, with the teammates gone, and the next open had them back. The read of the giver's last tasks
 * had failed for that one open, came back as no rows, and was taken for a giver with no tasks: an empty list was
 * written over the faces. A read that fails now leaves them as they were. Every person here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'

// One try, no waits: the retry's own backoff is `errorHandling.test.ts`'s to hold.
vi.mock('../utils/errorHandling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/errorHandling')>()
  return { ...actual, withSupabaseRetry: ((op: never, name: string) => actual.withSupabaseRetry(op, name, { maxRetries: 0, logRetries: false })) as typeof actual.withSupabaseRetry }
})

/** What each read answers next, and how often each was asked. */
const reads = vi.hoisted(() => ({
  tasks: 'rows' as 'rows' | 'none' | 'fails',
  people: 'rows' as 'rows' | 'fails',
  /** The giver's tasks, newest first, each with who it went to. */
  given: [] as Array<{ id: string; to: string[] }>,
  asked: { tasks: 0, people: 0 },
}))
vi.mock('../lib/supabase', () => {
  // A result's error is a plain object parsed from the answer, never an Error.
  const failure = { data: null, error: { message: 'AbortError: Lock was stolen by another request' }, status: 0 }
  function makeBuilder(table: string): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'limit']) builder[m] = () => builder
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => {
      let result: unknown
      if (table === 'checklist_items') {
        reads.asked.tasks += 1
        result = reads.tasks === 'fails' ? failure : { data: reads.tasks === 'none' ? [] : reads.given.map((t) => ({ id: t.id })), error: null }
      } else {
        reads.asked.people += 1
        result = reads.people === 'fails' ? failure : { data: reads.given.flatMap((t) => t.to.map((user_id) => ({ checklist_item_id: t.id, user_id }))), error: null }
      }
      return Promise.resolve(result).then(f, r)
    }
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table) } }
})

import { useRecentTaskAssignees } from './useRecentTaskAssignees'

const ME = 'rosa'
const settle = () => new Promise((r) => setTimeout(r, 30))
const openAndClose = () => renderHook((p: { open: boolean }) => useRecentTaskAssignees(ME, p.open), { initialProps: { open: true } })

afterEach(() => {
  cleanup()
  reads.tasks = 'rows'
  reads.people = 'rows'
  reads.given = []
  reads.asked = { tasks: 0, people: 0 }
})

describe('useRecentTaskAssignees, a read that fails (finding 542)', () => {
  it('control: the people given to last, newest task first', async () => {
    reads.given = [{ id: 't3', to: ['theo'] }, { id: 't2', to: ['imani'] }, { id: 't1', to: ['wes'] }]
    const { result } = openAndClose()
    await waitFor(() => expect(result.current).toEqual(['theo', 'imani', 'wes']))
  })

  it('an open whose read of the tasks fails keeps the faces it had, and the next open reads again', async () => {
    reads.given = [{ id: 't3', to: ['theo'] }, { id: 't2', to: ['imani'] }, { id: 't1', to: ['wes'] }]
    const { result, rerender } = openAndClose()
    await waitFor(() => expect(result.current).toEqual(['theo', 'imani', 'wes']))
    // A task is sent to the helper, the window shuts, and the open right after loses the sign-in lock.
    rerender({ open: false })
    reads.given = [{ id: 't4', to: ['zz-helper'] }, ...reads.given]
    reads.tasks = 'fails'
    rerender({ open: true })
    await waitFor(() => expect(reads.asked.tasks).toBe(2))
    await settle()
    expect(result.current).toEqual(['theo', 'imani', 'wes'])
    // The next open answers: the send moved its person to the front, by design.
    rerender({ open: false })
    reads.tasks = 'rows'
    rerender({ open: true })
    await waitFor(() => expect(result.current).toEqual(['zz-helper', 'theo', 'imani', 'wes']))
  })

  it('a read of the people that fails keeps the faces too', async () => {
    reads.given = [{ id: 't1', to: ['theo'] }]
    const { result, rerender } = openAndClose()
    await waitFor(() => expect(result.current).toEqual(['theo']))
    rerender({ open: false })
    reads.people = 'fails'
    rerender({ open: true })
    await waitFor(() => expect(reads.asked.people).toBe(2))
    await settle()
    expect(result.current).toEqual(['theo'])
  })

  it('a read that answers no tasks is an answer: a giver who has given none has no faces', async () => {
    reads.given = [{ id: 't1', to: ['theo'] }]
    const { result, rerender } = openAndClose()
    await waitFor(() => expect(result.current).toEqual(['theo']))
    rerender({ open: false })
    reads.tasks = 'none'
    rerender({ open: true })
    await waitFor(() => expect(result.current).toEqual([]))
  })
})
