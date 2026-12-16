/**
 * The GC desk's two presses that tell a job's people (punch list #494, 3c): a signed change order and an answered RFI.
 * Each writes its record first and asks `notify-job-change` after, with the kind and the id and never the words. A
 * refused record tells nobody, a no from the customer tells nobody, and a tell that fails leaves the record kept. The
 * client is a stub that answers what each case hands it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const next = vi.hoisted(() => ({
  rpc: { data: null as unknown, error: null as unknown, status: 200 },
  fn: { data: null as unknown, error: null as unknown },
  order: [] as string[],
  asks: [] as { name: string; body: unknown }[],
}))

vi.mock('../supabase', () => ({
  supabase: {
    rpc: (fn: string) => {
      next.order.push(`rpc:${fn}`)
      return Promise.resolve(next.rpc)
    },
    functions: {
      invoke: (name: string, options: { body: unknown }) => {
        next.order.push(`fn:${name}`)
        next.asks.push({ name, body: options.body })
        return Promise.resolve(next.fn)
      },
    },
  },
}))

import { answerChangeOrder } from './gcIo'
import { answerRfi } from './rfisIo'

const ANSWER = { text: 'Use the 4 inch line.', by: 'architect' as const, on: '2026-12-09' }

beforeEach(() => {
  next.rpc = { data: null, error: null, status: 200 }
  next.fn = { data: { success: true, told: 2, pushed: 1, held: 1, already: false }, error: null }
  next.order.length = 0
  next.asks.length = 0
})

describe('answerChangeOrder', () => {
  it('records a signed answer, then tells the job with the kind and the id', async () => {
    expect(await answerChangeOrder('co-1', true, '2026-12-09')).toEqual({ told: 2, pushed: 1, held: 1, already: false })
    expect(next.order).toEqual(['rpc:gc_answer_change_order', 'fn:notify-job-change'])
    expect(next.asks).toEqual([{ name: 'notify-job-change', body: { kind: 'gc_change_order_signed', id: 'co-1' } }])
  })

  it('tells nobody when the customer said no', async () => {
    expect(await answerChangeOrder('co-1', false, '2026-12-09')).toBeNull()
    expect(next.order).toEqual(['rpc:gc_answer_change_order'])
  })

  it('tells nobody when the record was refused', async () => {
    next.rpc = { data: null, error: { message: 'Only a sent change order takes an answer.', code: 'P0001' }, status: 400 }
    await expect(answerChangeOrder('co-1', true, '2026-12-09')).rejects.toBeTruthy()
    expect(next.asks).toEqual([])
  })

  it('keeps the record when the tell fails', async () => {
    next.fn = { data: null, error: { message: 'Edge Function returned a non-2xx status code' } }
    expect(await answerChangeOrder('co-1', true, '2026-12-09')).toBeNull()
    expect(next.order).toEqual(['rpc:gc_answer_change_order', 'fn:notify-job-change'])
  })
})

describe('answerRfi', () => {
  it('records the answer, then tells the job with the kind and the id', async () => {
    expect(await answerRfi('rfi-1', ANSWER as never)).toEqual({ told: 2, pushed: 1, held: 1, already: false })
    expect(next.order).toEqual(['rpc:gc_answer_rfi', 'fn:notify-job-change'])
    expect(next.asks).toEqual([{ name: 'notify-job-change', body: { kind: 'rfi_answered', id: 'rfi-1' } }])
  })

  it('tells nobody when the record was refused', async () => {
    next.rpc = { data: null, error: { message: 'That RFI is answered.', code: 'P0001' }, status: 400 }
    await expect(answerRfi('rfi-1', ANSWER as never)).rejects.toBeTruthy()
    expect(next.asks).toEqual([])
  })
})
