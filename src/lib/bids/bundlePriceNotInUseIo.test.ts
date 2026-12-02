import { describe, expect, it } from 'vitest'
import { loadBundlePricesOnBook, loadQuotedAssemblies, replaceLinesWithBundle } from './bundlePriceNotInUseIo'

// Every assembly, supply house and price here is made up.

type Answer = { data: unknown; error: { message: string } | null }
type Call = { table: string; steps: Array<{ method: string; args: unknown[] }> }

/** A client that answers each query from `answer`, which sees the table and the steps asked of it. */
function fakeClient(answer: (call: Call) => Answer) {
  const calls: Call[] = []
  const client = {
    from(table: string) {
      const call: Call = { table, steps: [] }
      calls.push(call)
      const builder: unknown = new Proxy(
        {},
        {
          get(_t, prop) {
            if (prop === 'then') return (resolve: (v: unknown) => void) => resolve(answer(call))
            return (...args: unknown[]) => {
              call.steps.push({ method: String(prop), args })
              return builder
            }
          },
        },
      )
      return builder
    },
  }
  return { client: client as unknown as Parameters<typeof loadBundlePricesOnBook>[0], calls }
}
const did = (call: Call, method: string) => call.steps.some((s) => s.method === method)

describe('loadBundlePricesOnBook', () => {
  it('reads every price with its house, in a stable order', async () => {
    const { client, calls } = fakeClient(() => ({
      data: [
        { template_id: 'a1', supply_house_id: 'h1', price: '2544.60', supply_houses: { name: 'North Yard Supply' } },
        { template_id: 'a2', supply_house_id: 'h2', price: 498, supply_houses: null },
      ],
      error: null,
    }))
    expect(await loadBundlePricesOnBook(client)).toEqual([
      { templateId: 'a1', supplyHouseId: 'h1', supplyHouseName: 'North Yard Supply', price: 2544.6 },
      { templateId: 'a2', supplyHouseId: 'h2', supplyHouseName: 'Supply house', price: 498 },
    ])
    expect(calls[0]!.table).toBe('material_template_prices')
    expect(calls[0]!.steps).toContainEqual({ method: 'order', args: ['id', { ascending: true }] })
    expect(calls[0]!.steps).toContainEqual({ method: 'range', args: [0, 999] })
  })

  it('throws when a page fails, so a failed read is never an empty list', async () => {
    const { client } = fakeClient(() => ({ data: null, error: { message: 'the page was refused' } }))
    await expect(loadBundlePricesOnBook(client)).rejects.toThrow()
  })
})

describe('loadQuotedAssemblies', () => {
  const prices = [
    { templateId: 'a1', supplyHouseId: 'h1', supplyHouseName: 'North Yard Supply', price: 10 },
    { templateId: 'a2', supplyHouseId: 'h1', supplyHouseName: 'North Yard Supply', price: 20 },
    { templateId: 'other-trade', supplyHouseId: 'h1', supplyHouseName: 'North Yard Supply', price: 30 },
  ]

  it('reads the parts of the quoted assemblies the tab knows, and marks one that nests another', async () => {
    const { client, calls } = fakeClient(() => ({
      data: [
        { template_id: 'a1', item_type: 'part', part_id: 'cooler', nested_template_id: null, quantity: '1' },
        { template_id: 'a1', item_type: 'part', part_id: 'stop', nested_template_id: null, quantity: 2 },
        { template_id: 'a2', item_type: 'template', part_id: null, nested_template_id: 'a1', quantity: 1 },
      ],
      error: null,
    }))
    const known = [{ id: 'a1', name: 'EWC-1 - Maple Clinic' }, { id: 'a2', name: 'Restroom set' }, { id: 'a3', name: 'No price here' }]
    expect(await loadQuotedAssemblies(client, prices, known)).toEqual([
      { id: 'a1', name: 'EWC-1 - Maple Clinic', items: [{ partId: 'cooler', quantity: 1 }, { partId: 'stop', quantity: 2 }], nested: false },
      { id: 'a2', name: 'Restroom set', items: [], nested: true },
    ])
    expect(calls).toHaveLength(1)
    expect(calls[0]!.steps).toContainEqual({ method: 'in', args: ['template_id', ['a1', 'a2']] })
  })

  it('asks for nothing when no quoted assembly is one the tab knows', async () => {
    const { client, calls } = fakeClient(() => ({ data: [], error: null }))
    expect(await loadQuotedAssemblies(client, prices, [{ id: 'a3', name: 'No price here' }])).toEqual([])
    expect(calls).toHaveLength(0)
  })
})

describe('replaceLinesWithBundle', () => {
  const input = { bidId: 'bid-1', bidVersionId: null, countRowId: 'r1', templateId: 'a1', unitPrice: 2544.6, savedLineIds: ['l1', 'l2'], sequenceOrder: 3 }

  it('puts the bundle line in, then deletes the part lines', async () => {
    const { client, calls } = fakeClient((call) => (did(call, 'insert') ? { data: { id: 'new-line' }, error: null } : { data: [{ id: 'l1' }, { id: 'l2' }], error: null }))
    expect(await replaceLinesWithBundle(client, input)).toEqual({ ok: true, lineId: 'new-line' })
    expect(calls).toHaveLength(2)
    const inserted = calls[0]!.steps.find((s) => s.method === 'insert')!.args[0]
    expect(inserted).toMatchObject({ bid_id: 'bid-1', bid_version_id: null, count_row_id: 'r1', part_id: null, quantity: 1, unit_price: 2544.6, source_template_id: 'a1', sequence_order: 3 })
    expect(calls[1]!.steps).toContainEqual({ method: 'in', args: ['id', ['l1', 'l2']] })
  })

  it('changes nothing when the bundle line is refused', async () => {
    const { client, calls } = fakeClient(() => ({ data: null, error: { message: 'new row violates row-level security policy' } }))
    const res = await replaceLinesWithBundle(client, input)
    expect(res.ok).toBe(false)
    expect(calls).toHaveLength(1)
  })

  it('takes the bundle line out again when the part lines cannot be deleted', async () => {
    const { client, calls } = fakeClient((call) => {
      if (did(call, 'insert')) return { data: { id: 'new-line' }, error: null }
      if (did(call, 'in')) return { data: [], error: null }
      return { data: null, error: null }
    })
    const res = await replaceLinesWithBundle(client, input)
    expect(res).toMatchObject({ ok: false, goneLineIds: [] })
    expect(calls).toHaveLength(3)
    expect(calls[2]!.steps).toContainEqual({ method: 'eq', args: ['id', 'new-line'] })
    expect(did(calls[2]!, 'delete')).toBe(true)
  })

  it('names the part lines that did go when only some were deleted', async () => {
    const { client } = fakeClient((call) => {
      if (did(call, 'insert')) return { data: { id: 'new-line' }, error: null }
      if (did(call, 'in')) return { data: [{ id: 'l1' }], error: null }
      return { data: null, error: null }
    })
    expect(await replaceLinesWithBundle(client, input)).toMatchObject({ ok: false, goneLineIds: ['l1'] })
  })

  it('asks for no delete on a fixture whose lines were never saved', async () => {
    const { client, calls } = fakeClient(() => ({ data: { id: 'new-line' }, error: null }))
    expect(await replaceLinesWithBundle(client, { ...input, savedLineIds: [] })).toEqual({ ok: true, lineId: 'new-line' })
    expect(calls).toHaveLength(1)
  })
})
