import { describe, expect, it, vi } from 'vitest'
import { tellOfficeOfShortLoad, toldOfficeWords } from './deliveryShortTold'

const db = (invoke: (name: string, opts: { body: unknown }) => Promise<{ data: unknown; error: unknown }>) => ({ functions: { invoke } }) as unknown as Parameters<typeof tellOfficeOfShortLoad>[0]

describe('the ask', () => {
  it('names the arrival and reads the counts back', async () => {
    const invoke = vi.fn(async () => ({ data: { success: true, told: 2, pushed: 1, held: 1, already: false }, error: null }))
    expect(await tellOfficeOfShortLoad(db(invoke), 'a-1')).toEqual({ told: 2, pushed: 1, held: 1, already: false })
    expect(invoke).toHaveBeenCalledWith('notify-job-change', { body: { kind: 'delivery_short', id: 'a-1' } })
  })

  it('answers null for a refusal, a throw and a call that takes too long', async () => {
    expect(await tellOfficeOfShortLoad(db(async () => ({ data: null, error: { message: 'no' } })), 'a-1')).toBeNull()
    expect(await tellOfficeOfShortLoad(db(async () => Promise.reject(new Error('offline'))), 'a-1')).toBeNull()
    expect(await tellOfficeOfShortLoad(db(() => new Promise(() => {})), 'a-1', 5)).toBeNull()
  })
})

describe('the words', () => {
  it('counts the people told, and says nothing when nobody was', () => {
    expect(toldOfficeWords({ told: 1, pushed: 1, held: 0, already: false })).toBe('Told 1 person in the office.')
    expect(toldOfficeWords({ told: 3, pushed: 2, held: 1, already: false })).toBe('Told 3 people in the office.')
    expect(toldOfficeWords({ told: 0, pushed: 0, held: 0, already: true })).toBe('')
    expect(toldOfficeWords(null)).toBe('')
  })
})
