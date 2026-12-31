import { expect, it, vi } from 'vitest'
import { comparison, flag, gap, type Item } from './fableReview'
import type { AstraEstimate } from './astraBid'
import { price, request, model } from '../../../supabase/functions/fable-estimate/estimate'
import { absent, batchBody, collect, submit, receipt } from '../../../supabase/functions/fable-estimate/batch'
const book = {
  miles: 10,
  entries: [
    { name: 'Drain', id: 'dr', rate: 425, labor: 2, version: '1' },
    {
      name: 'Travel & Rentals (per mile from office)',
      id: 'tr',
      rate: 2,
      version: '1',
    },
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
  const noisy = {
    ...book, reviews: ['picked 818181'], answers: ['match robot'], total: 818181,
    entries: book.entries.map(e => ({ ...e, astra: { qty: 999 }, note: 'another bid' })),
  }
  expect(request('sample', noisy, 1)).toEqual(request('sample', book, 1))
  expect(batchBody('same', new Uint8Array([3]), noisy, 1)).toEqual(batchBody('same', new Uint8Array([3]), book, 1))
  for (const field of ['name', 'labor']) {
    const entries = book.entries.map(e => ({ ...e, [field]: { decision: 'private' } }))
    expect(() => request('sample', { ...book, entries }, 1)).toThrow('invalid')
  }
})
it('prices in the app, with installed labor and the same travel day calculation', () => {
  const priced = price({ ...result, total: 1 }, book, 1)
  expect(priced).toMatchObject({
    days: 3,
    travel: 60,
    building: 7650,
    total: 7710,
  })
  for (const bad of [{ book: 0 }, { qty: -3 }, { page: 2 }, { hours: 0 }])
    expect(() => price({ ...result, items: [{ ...item, ...bad }] }, book, 1)).toThrow()
})
const row = {
  ...item,
  entry: 'Drain',
  amount: 7650,
  rate: 425,
  book: '1',
} as Item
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
      message: {
        model,
        stop_reason: 'end_turn',
        content: [{ type: 'text', text: JSON.stringify(result) }],
      },
    },
  }
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: handle }))
    .mockResolvedValueOnce(Response.json({ id: handle, processing_status: 'in_progress' }))
    .mockResolvedValueOnce(
      Response.json({
        id: handle,
        processing_status: 'ended',
        results_url: 'https://invalid.example',
      }),
    )
    .mockResolvedValueOnce(Response.json(body))
  vi.stubGlobal('fetch', send)
  try {
    expect(await submit('key', id, new Uint8Array([1, 2, 3]), book, 1)).toBe(handle)
    const sent = JSON.parse(new TextDecoder().decode(send.mock.calls[0]![1].body))
    expect(sent.requests).toHaveLength(1)
    expect(sent.requests[0]).toMatchObject({
      custom_id: id,
      params: { model, output_config: { effort: 'xhigh' } },
    })
    expect(JSON.stringify(sent)).not.toContain('425')
    const job = { id, handle, book, pages: 1, owner: 'staff' }
    expect(await collect('key', job)).toBeNull()
    expect(await collect('key', job)).toMatchObject({
      total: 7710,
      effort: 'xhigh',
    })
    expect(send.mock.calls[3]![0]).toBe('https://api.anthropic.com/v1/messages/batches/msgbatch_demo/results')
    expect(() => receipt(JSON.stringify(body), 'another', book, 1)).toThrow()
    expect(() => receipt(JSON.stringify([body, body]), id, book, 1)).toThrow()
  } finally {
    vi.unstubAllGlobals()
  }
})
it('distinguishes unfinished replies without exposing provider data or pricing truncated output', () => {
  const stopped = (stop_reason: string) => ({
    type: 'succeeded',
    message: {
      model,
      stop_reason,
      content: [{ type: 'text', text: JSON.stringify(result) }],
    },
  })
  const failed = (type: string) => ({
    type: 'errored',
    error: { error: { type, message: 'private' } },
  })
  for (const [data, reason] of [
    [stopped('max_tokens'), 'output_limit'],
    [stopped('refusal'), 'declined'],
    [stopped('unknown'), 'incomplete'],
    [failed('invalid_request_error'), 'request'],
    [failed('rate_limit_error'), 'limit'],
    [failed('permission_error'), 'access'],
    [failed('other'), 'provider'],
    [{ type: 'expired' }, 'expired'],
    [{ type: 'canceled' }, 'cancelled'],
  ] as const) {
    const response = JSON.stringify({ custom_id: 'demo', result: data })
    expect(() => receipt(response, 'demo', book, 1)).toThrow(new RegExp('^' + reason + '$'))
  }
})
it('keeps the exact PDF bytes through large uploads and block boundaries', () => {
  for (const n of [1, 2, 3, 12287, 12288, 12289, 12 * 1024 * 1024]) {
    const pdf = new Uint8Array(n)
    for (let i = 0; i < n; i++) pdf[i] = i % 251
    const body = batchBody('first', pdf, book, 3)
    const decoded = JSON.parse(new TextDecoder().decode(body)).requests[0].params
    expect(decoded.messages[0].content[0].source.data === Buffer.from(pdf).toString('base64')).toBe(true)
    expect(decoded.output_config.effort).toBe('xhigh')
  }
})
it('requires proof of absence before recovery and never reads another result', async () => {
  const from = '2025-01-01T00:00:00Z',
    until = '2025-01-01T00:10:00Z'
  const p = { id: 'first', from, until, known: ['msgbatch_one'] }
  const one = { id: 'msgbatch_one', created_at: from },
    two = { ...one, id: 'msgbatch_other' }
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  try {
    for (const [list, expected] of [
      [{ data: [one], has_more: false }, true],
      [{ data: [], has_more: false }, false],
      [{ data: [one, two], has_more: false }, false],
      [{ data: [one], has_more: true }, false],
      [{ data: [one, { id: 'unverified' }], has_more: false }, false],
    ] as const) {
      send.mockResolvedValueOnce(Response.json(list))
      expect(await absent('key', p)).toBe(expected)
    }
    expect(await absent('key', { ...p, known: null })).toBe(false)
    expect(send.mock.calls.every(([url]) => url.endsWith('batches?limit=100'))).toBe(true)
  } finally {
    vi.unstubAllGlobals()
  }
})
it('retains missing catalog lines and their labor without supplying a total', () => {
  const held = price(
    {
      ...result,
      items: [item, { ...item, item: 'Master mixing valve', book: 0, qty: 1, hours: 6 }],
    },
    book,
    1,
    true,
  )
  expect(held).toMatchObject({ total: null, hours: 42, building: 7650 })
  expect(held.items[1]).toMatchObject({
    amount: null,
    rate: null,
    entry: null,
    qty: 1,
  })
  expect(() => price({ ...result, items: [item, { ...item, book: 0, qty: -1 }] }, book, 1, true)).toThrow()
})
it('keeps independently supplied marks through pricing and ignores invalid annotation text', () => {
  const plotted = { ...item, plot: '1:10,20 40,30' }
  const takeoff = price(
    {
      ...result,
      scales: '1:0,0,400,0,50',
      items: [plotted, { ...item, plot: 'bad' }],
    },
    book,
    1,
  )
  expect(takeoff.items[0]?.plot).toBe(plotted.plot)
  expect(takeoff.items[1]?.plot).toBeUndefined()
  expect(takeoff.scales).toBe('1:0,0,400,0,50')
  expect(takeoff.building).toBe(15300)
  expect(JSON.stringify(request('pdf', book, 1))).not.toContain(plotted.plot)
})
