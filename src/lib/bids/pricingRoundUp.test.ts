import { describe, expect, it } from 'vitest'
import { pipeDefaults, pipeOrder, pipeSale, stickLength, type PipeGroup } from './pricingRoundUp'

const rule = { increment: 20, unit: 'ft_stick' } as const
const counts = new Map([['a', 31], ['b', 40]])
const group: PipeGroup = {
  part: { id: 'copper', name: 'Copper', part_types: { order_increment: 10, order_increment_unit: 'ft_stick' } },
  lines: [
    { id: 'one', part_id: 'copper', count_row_id: 'a', quantity: 1, unit_price: 5, order_increment: 10, order_increment_unit: 'ft_stick' },
    { id: 'two', part_id: 'copper', count_row_id: 'b', quantity: 1, unit_price: 5, order_increment: null },
  ],
}

describe('Round up in Pricing', () => {
  it.each([[71, 80], [80, 80], [80.01, 100], [41.79, 60], [0.1 + 19.9, 20]])('previews %s feet without a part', (n, ordered) => {
    expect(pipeOrder(null, new Map([['a', n]]), 'a', rule)).toMatchObject({ ordered, singleRun: true, costChange: 0 })
  })
  it('rounds one part across rows including unsnapped lines, deducting the previous extra', () => {
    expect(pipeOrder(group, counts, 'a', rule)).toMatchObject({ needed: 71, ordered: 80, packs: 4, extra: 9, costChange: 0, rows: 2, singleRun: false })
    expect(group.lines[1]?.order_increment).toBeNull()
    expect(pipeOrder(group, counts, 'a', { increment: 100, unit: 'ft_coil' })?.costChange).toBe(100)
  })
  it('respects per-fixture quantities and rejects missing or zero counts', () => {
    const g = { ...group, lines: [{ ...group.lines[0]!, quantity: 2 }] }
    expect(pipeOrder(g, counts, 'a', rule)).toMatchObject({ needed: 62, ordered: 80, singleRun: false, costChange: 50 })
    expect(pipeOrder(group, new Map([['a', 31]]), 'a', rule)).toBeNull()
    expect(pipeOrder(null, new Map([['a', 0]]), 'a', rule)).toBeNull()
  })
  it('prefers saved rules over part then type and protects pieces', () => {
    const part = { ...group.part, order_increment: 50, order_increment_unit: 'ft_coil' }
    expect(pipeDefaults({ ...group, part })).toMatchObject({ rule: { increment: 10 }, mixed: true })
    expect(pipeDefaults({ part, lines: [] }).rule).toEqual({ increment: 50, unit: 'ft_coil' })
    expect(pipeDefaults({ part: group.part, lines: [] }).rule?.increment).toBe(10)
    expect(pipeDefaults({ part: { ...part, order_increment_unit: 'box' }, lines: [] }).pieces).toBe(true)
  })
  it('checks storage precision and shows the actual sale after cent rounding', () => {
    for (const bad of ['', '0', '-1', '1e4', '1,5', '1.00001', '100000000']) expect(stickLength(bad)).toBeNull()
    expect(stickLength('20.125')).toBe(20.125)
    expect(pipeSale('30', 80, 71)?.unit).toBe(33.8)
    expect(pipeSale('30', 80, 71)?.total).toBeCloseTo(2399.8)
    expect(pipeSale('', 80, 71)).toBeNull()
  })
})
