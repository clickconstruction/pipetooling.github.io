import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { Database } from '../../types/database'
import { jobToldOf, sayDayMoved, toldDayMovedWords, toldOnJobWords, withToldWords } from './tellJob'
import { tellJobOfChange } from './tellJobIo'

type Db = Pick<SupabaseClient<Database>, 'functions'>

function fakeDb(invoke: (name: string, opts: { body: unknown }) => Promise<{ data: unknown; error: unknown }>): { db: Db; calls: Array<[string, unknown]> } {
  const calls: Array<[string, unknown]> = []
  const db = {
    functions: {
      invoke: (name: string, opts: { body: unknown }) => {
        calls.push([name, opts.body])
        return invoke(name, opts)
      },
    },
  } as unknown as Db
  return { db, calls }
}

describe('jobToldOf', () => {
  it('reads the function’s counts', () => {
    expect(jobToldOf({ success: true, told: 3, pushed: 2, held: 1, already: false })).toEqual({ told: 3, pushed: 2, held: 1, already: false })
    expect(jobToldOf({ success: true, told: 0, pushed: 0, held: 0, already: true })).toEqual({ told: 0, pushed: 0, held: 0, already: true })
  })

  it('reads a refusal, and anything that is no answer, as nothing', () => {
    expect(jobToldOf({ error: 'Your role does not make this change' })).toBeNull()
    expect(jobToldOf(null)).toBeNull()
    expect(jobToldOf('ok')).toBeNull()
    expect(jobToldOf({ success: true, told: 'many' })).toEqual({ told: 0, pushed: 0, held: 0, already: false })
  })
})

describe('the words a press adds', () => {
  it('says how many were told, and nothing when nobody was', () => {
    expect(toldOnJobWords({ told: 3, pushed: 2, held: 1, already: false })).toBe('Told 3 on the job.')
    expect(toldOnJobWords({ told: 0, pushed: 0, held: 0, already: true })).toBe('')
    expect(toldOnJobWords(null)).toBe('')
  })

  it('follows the press’s own notice', () => {
    expect(withToldWords('Change order 2 is on ZZ Test Job.', { told: 1, pushed: 1, held: 0, already: false })).toBe('Change order 2 is on ZZ Test Job. Told 1 on the job.')
    expect(withToldWords('Change order 2 is on ZZ Test Job.', null)).toBe('Change order 2 is on ZZ Test Job.')
  })
})

describe('a saved move of the schedule', () => {
  it('counts the people whose days moved', () => {
    expect(toldDayMovedWords({ told: 1, pushed: 1, held: 0, already: false })).toBe('Told 1 person their day moved.')
    expect(toldDayMovedWords({ told: 2, pushed: 0, held: 2, already: false })).toBe('Told 2 people their days moved.')
    expect(toldDayMovedWords({ told: 0, pushed: 0, held: 0, already: true })).toBe('')
    expect(toldDayMovedWords(null)).toBe('')
  })

  it('says it when the tell answers, and says nothing for nobody told, no tell, or a tell that fails', async () => {
    const said: string[] = []
    const say = (words: string) => void said.push(words)
    sayDayMoved(Promise.resolve({ told: 2, pushed: 2, held: 0, already: false }), say)
    sayDayMoved(Promise.resolve(null), say)
    sayDayMoved(Promise.reject(new Error('down')), say)
    sayDayMoved(undefined, say)
    await new Promise((r) => setTimeout(r, 0))
    expect(said).toEqual(['Told 2 people their days moved.'])
  })
})

describe('tellJobOfChange', () => {
  it('hands the function the kind and the id, never words', async () => {
    const { db, calls } = fakeDb(async () => ({ data: { success: true, told: 2, pushed: 2, held: 0, already: false }, error: null }))
    expect(await tellJobOfChange(db, { kind: 'change_order_signed', id: 'co-1' })).toEqual({ told: 2, pushed: 2, held: 0, already: false })
    expect(calls).toEqual([['notify-job-change', { kind: 'change_order_signed', id: 'co-1' }]])
  })

  it('answers nothing for a refusal and for a call that throws, and never throws itself', async () => {
    const refused = fakeDb(async () => ({ data: null, error: { message: 'Edge Function returned a non-2xx status code' } }))
    expect(await tellJobOfChange(refused.db, { kind: 'change_order_signed', id: 'co-1' })).toBeNull()
    const thrown = fakeDb(async () => {
      throw new Error('Failed to fetch')
    })
    expect(await tellJobOfChange(thrown.db, { kind: 'change_order_signed', id: 'co-1' })).toBeNull()
  })

  it('goes on without the count when the function is slow', async () => {
    vi.useFakeTimers()
    try {
      const slow = fakeDb(() => new Promise(() => undefined))
      const waiting = tellJobOfChange(slow.db, { kind: 'change_order_signed', id: 'co-1' }, 50)
      await vi.advanceTimersByTimeAsync(60)
      expect(await waiting).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
