import { expect, it, vi } from 'vitest'
import { comparison, flag, gap, type Item } from './fableReview'
import type { AstraEstimate } from './astraBid'
import { price, request, model } from '../../../supabase/functions/fable-estimate/estimate'
import { collect, submit, receipt } from '../../../supabase/functions/fable-estimate/batch'
const book = {
  miles: 10,
  entries: [
    { name: 'Drain', id: 'dr', rate: 425, labor: 2, version: '1' },
    { name: 'Travel & Rentals (per mile from office)', id: 'tr', rate: 2, version: '1' },
  ],
}
const item = {
  qty: 18,
  item: 'Drain',
  page: 1,
  source: 'P101',
  section: 'fixture',
  book: 1,
  unit: 'ea',
  hours: 36,
  match: 'direct',
  method: 'counted',
}
const result = {
  items: [item],
  crew: 2,
  scheduledDays: 0,
  sheets: ['P101'],
  basis: 'Base',
  assumptions: '',
  exclusions: '',
  uncertainty: '',
}
it('keeps human strategy, amounts, rates, answers and previous estimates outside the request', () => {
  const content = JSON.stringify(request('sample', { ...book, previous: 'do not send' } as typeof book, 1))
  expect(content).toContain(model)
  expect(content).toContain('Drain')
  expect(content).not.toContain('425')
  expect(content).not.toContain('do not send')
})
it('prices in the app, with installed labor and the same travel day calculation', () => {
  const priced = price({ ...result, total: 1 }, book, 1)
  expect(priced).toMatchObject({ days: 3, travel: 60, building: 7650, total: 7710 })
  for (const bad of [{ book: 0 }, { qty: -3 }, { page: 2 }, { hours: 0 }])
    expect(() => price({ ...result, items: [{ ...item, ...bad }] }, book, 1)).toThrow()
})
const row = { ...item, entry: 'Drain', amount: 7650, rate: 425, book: '1' } as Item
const a = (items: Item[]) => ({ items }) as AstraEstimate
it('flags shared mistakes while keeping omissions separate from zero', () => {
  const [r] = comparison(a([row]), a([row]), [{ fixture: 'Drain', count: 14 }])
  expect(flag(r!)).toBe('Both differ from you')
  expect(gap(r!)).toBe(0)
  const [omission] = comparison(a([row]), a([]), [])
  expect(flag(omission!)).toBe('Check scope')
  expect(omission!.mine).toBeUndefined()
  expect(gap(omission!)).toBe(7650)
})
it('groups split takeoff lines and keeps prices or units apart', () => {
  const half = { ...row, qty: 9, amount: 3825, hours: 18 }
  const counts = [{ fixture: 'Drain', count: 18, unit: 'ea' }]
  const rows = comparison(a([half, half]), a([row]), counts)
  expect(rows).toHaveLength(1)
  expect(flag(rows[0]!)).toBe('')
  expect(comparison(a([row]), a([{ ...row, unit: 'ft' }]), counts)).toHaveLength(2)
})
it('submits one blind Extra High request and polls only the matching receipt', async () => {
  const id = 'attempt',
    handle = 'msgbatch_demo'
  const body = {
    custom_id: id,
    result: {
      type: 'succeeded',
      message: { model, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(result) }] },
    },
  }
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: handle }))
    .mockResolvedValueOnce(Response.json({ id: handle, processing_status: 'in_progress' }))
    .mockResolvedValueOnce(
      Response.json({ id: handle, processing_status: 'ended', results_url: 'https://invalid.example' }),
    )
    .mockResolvedValueOnce(Response.json(body))
  vi.stubGlobal('fetch', send)
  try {
    expect(await submit('key', id, 'pdf', book, 1)).toBe(handle)
    const sent = JSON.parse(send.mock.calls[0]![1].body)
    expect(sent.requests).toHaveLength(1)
    expect(sent.requests[0]).toMatchObject({ custom_id: id, params: { model, output_config: { effort: 'xhigh' } } })
    expect(JSON.stringify(sent)).not.toContain('425')
    const job = { id, handle, book, pages: 1, owner: 'staff' }
    expect(await collect('key', job)).toBeNull()
    expect(await collect('key', job)).toMatchObject({ total: 7710, effort: 'xhigh' })
    expect(send.mock.calls[3]![0]).toBe('https://api.anthropic.com/v1/messages/batches/msgbatch_demo/results')
    expect(() => receipt(JSON.stringify(body), 'another', book, 1)).toThrow()
    expect(() => receipt(JSON.stringify([body, body]), id, book, 1)).toThrow()
  } finally {
    vi.unstubAllGlobals()
  }
})
