import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  bundlePricesNotInUse,
  notInUseBatchWords,
  notInUseGap,
  notInUseHeadline,
  notInUseHeldFoot,
  notInUseLockedWords,
  notInUseOutcome,
  notInUsePartLineWords,
  notInUseReady,
  notInUseWhy,
  type BundlePriceOnBook,
  type NotInUseFixture,
  type NotInUseLine,
} from './bundlePriceNotInUse'
import type { KnownAssembly } from '../materials/priceSheet/sheetFixtures'

// Every fixture, assembly, supply house and price here is made up.
const fixtures: NotInUseFixture[] = [
  { id: 'r1', fixture: 'EWC-1', count: 2 },
  { id: 'r2', fixture: 'MS-1', groupTag: 'Wing B', count: 1 },
  { id: 'r3', fixture: 'L-2', count: 4 },
]
const line = (countRowId: string, partId: string | null, quantity: number, unitPrice: number, sourceTemplateId: string | null = null): NotInUseLine => ({ countRowId, partId, quantity, unitPrice, sourceTemplateId })
const assemblies: KnownAssembly[] = [
  { id: 'a-ewc', name: 'EWC-1 - Maple Clinic', items: [{ partId: 'cooler', quantity: 1 }, { partId: 'stop', quantity: 2 }] },
  { id: 'a-ms', name: 'MS-1 - Maple Clinic', items: [{ partId: 'sink', quantity: 1 }] },
  { id: 'a-l2', name: 'L-2 - Maple Clinic', items: [{ partId: 'lav', quantity: 1 }, { partId: 'trap', quantity: 1 }] },
]
const price = (templateId: string, supplyHouseId: string, supplyHouseName: string, amount: number): BundlePriceOnBook => ({ templateId, supplyHouseId, supplyHouseName, price: amount })
const prices: BundlePriceOnBook[] = [
  price('a-ewc', 'h1', 'North Yard Supply', 2544.6),
  price('a-ms', 'h2', 'Cedar Pipe Co', 498),
  price('a-l2', 'h1', 'North Yard Supply', 410),
  price('a-l2', 'h2', 'Cedar Pipe Co', 395.5),
]
const lines: NotInUseLine[] = [
  line('r1', 'cooler', 1, 2200.19),
  line('r1', 'stop', 2, 105.25),
  line('r2', 'sink', 1, 512.2),
  line('r3', 'lav', 1, 300),
  line('r3', 'trap', 1, 88.1),
]

describe('bundlePricesNotInUse', () => {
  it('lists each fixture whose part lines match a quoted assembly, in the bid’s order, with both figures', () => {
    const rows = bundlePricesNotInUse({ fixtures, lines, assemblies, prices })
    expect(rows.map((r) => r.fixture)).toEqual(['EWC-1', 'MS-1 · Wing B', 'L-2'])
    expect(rows[0]).toMatchObject({ countRowId: 'r1', count: 2, partLineCount: 2, partsEach: 2410.69, assemblyId: 'a-ewc', assemblyName: 'EWC-1 - Maple Clinic' })
    expect(rows[0]!.only).toEqual({ supplyHouseId: 'h1', supplyHouseName: 'North Yard Supply', price: 2544.6 })
  })

  it('holds a fixture two houses quote, the lowest price first', () => {
    const l2 = bundlePricesNotInUse({ fixtures, lines, assemblies, prices }).find((r) => r.countRowId === 'r3')!
    expect(l2.only).toBeNull()
    expect(l2.prices.map((p) => p.price)).toEqual([395.5, 410])
  })

  it('drops a fixture whose lines were changed after its assembly was saved', () => {
    const changed = lines.map((l) => (l.countRowId === 'r1' && l.partId === 'stop' ? { ...l, quantity: 3 } : l))
    expect(bundlePricesNotInUse({ fixtures, lines: changed, assemblies, prices }).map((r) => r.countRowId)).toEqual(['r2', 'r3'])
    const added = [...lines, line('r2', 'strainer', 1, 12)]
    expect(bundlePricesNotInUse({ fixtures, lines: added, assemblies, prices }).map((r) => r.countRowId)).toEqual(['r1', 'r3'])
  })

  it('leaves off a fixture that already holds a bundle line, and one with no lines', () => {
    const bundled = [...lines.filter((l) => l.countRowId !== 'r2'), line('r2', null, 1, 498, 'a-ms')]
    expect(bundlePricesNotInUse({ fixtures, lines: bundled, assemblies, prices }).map((r) => r.countRowId)).toEqual(['r1', 'r3'])
    const mixed = [...lines, line('r1', null, 1, 90, 'a-ms')]
    expect(bundlePricesNotInUse({ fixtures, lines: mixed, assemblies, prices }).map((r) => r.countRowId)).toEqual(['r2', 'r3'])
  })

  it('does not count a blank line a person has not filled yet', () => {
    const withBlank = [...lines, line('r2', null, 1, 0)]
    expect(bundlePricesNotInUse({ fixtures, lines: withBlank, assemblies, prices }).find((r) => r.countRowId === 'r2')?.partLineCount).toBe(1)
  })

  it('reads one part split over two lines as its sum', () => {
    const split = [line('r1', 'cooler', 1, 2200.19), line('r1', 'stop', 1, 105.25), line('r1', 'stop', 1, 105.25), ...lines.filter((l) => l.countRowId !== 'r1')]
    const row = bundlePricesNotInUse({ fixtures, lines: split, assemblies, prices }).find((r) => r.countRowId === 'r1')!
    expect(row.partLineCount).toBe(3)
    expect(row.partsEach).toBe(2410.69)
  })

  it('never matches an assembly with no price, one that nests another, or a price that is not above zero', () => {
    expect(bundlePricesNotInUse({ fixtures, lines, assemblies, prices: [] })).toEqual([])
    const nested = assemblies.map((a) => (a.id === 'a-ms' ? { ...a, nested: true } : a))
    expect(bundlePricesNotInUse({ fixtures, lines, assemblies: nested, prices }).map((r) => r.countRowId)).toEqual(['r1', 'r3'])
    const zero = prices.map((p) => (p.templateId === 'a-ms' ? { ...p, price: 0 } : p))
    expect(bundlePricesNotInUse({ fixtures, lines, assemblies, prices: zero }).map((r) => r.countRowId)).toEqual(['r1', 'r3'])
  })

  it('finds the quoted assembly when a twin with no price has the earlier name', () => {
    const twin = [{ id: 'a-twin', name: 'A twin with no price', items: [{ partId: 'sink', quantity: 1 }] }, ...assemblies]
    expect(bundlePricesNotInUse({ fixtures, lines, assemblies: twin, prices }).find((r) => r.countRowId === 'r2')?.assemblyId).toBe('a-ms')
  })

  it('counts the part lines at no price', () => {
    const unpriced = lines.map((l) => (l.partId === 'trap' ? { ...l, unitPrice: 0 } : l))
    const row = bundlePricesNotInUse({ fixtures, lines: unpriced, assemblies, prices }).find((r) => r.countRowId === 'r3')!
    expect(row.unpricedLines).toBe(1)
    expect(notInUsePartLineWords(row)).toEqual({ lines: '2 part lines add up to', unpriced: '1 has no price yet' })
    expect(notInUsePartLineWords({ partLineCount: 1, unpricedLines: 0 })).toEqual({ lines: '1 part line adds up to', unpriced: null })
  })
})

describe('the list’s words', () => {
  const rows = bundlePricesNotInUse({ fixtures, lines, assemblies, prices })

  it('says how many fixtures, and nothing when none qualifies', () => {
    expect(plainSentence(notInUseHeadline(rows)!)).toBe('3 fixtures have a bundle price that is not in use.')
    expect(plainSentence(notInUseHeadline(rows.slice(0, 1))!)).toBe('1 fixture has a bundle price that is not in use.')
    expect(notInUseHeadline([])).toBeNull()
    expect(notInUseWhy(rows)).toMatch(/^Each one’s part lines/)
    expect(notInUseWhy(rows.slice(0, 1))).toMatch(/^Its part lines/)
  })

  it('counts the batch press and names what it holds', () => {
    expect(notInUseReady(rows).map((r) => r.countRowId)).toEqual(['r1', 'r2'])
    const all = notInUseBatchWords(rows)
    expect(all.button).toBe('Use 2 bundle prices · 1 has more than one price ▸')
    expect(all.dead).toBe(false)
    expect(notInUseBatchWords(rows.slice(0, 2)).button).toBe('Use 2 bundle prices')
    const heldOnly = notInUseBatchWords(rows.slice(2))
    expect(heldOnly.dead).toBe(true)
    expect(notInUseHeldFoot(rows)).toBe('1 fixture is held. It stays here for you to pick its price.')
    expect(notInUseHeldFoot(rows.slice(0, 2))).toBeNull()
  })

  it('says how a house’s price sits beside the part lines', () => {
    expect(notInUseGap(rows[0]!, 2544.6)).toEqual({ direction: 'more', amount: 133.91 })
    expect(notInUseGap(rows[1]!, 498)).toEqual({ direction: 'less', amount: 14.2 })
    expect(notInUseGap({ partsEach: 498 }, 498)).toEqual({ direction: 'same', amount: 0 })
  })

  it('says what a batch did, past a row that failed', () => {
    expect(notInUseOutcome(2, 0)).toMatchObject({ line: 'Changed 2 fixtures.', tone: 'success' })
    const mixed = notInUseOutcome(1, 1)
    expect(mixed.line).toBe('Changed 1 fixture. 1 did not change.')
    expect(mixed.tone).toBe('warning')
  })

  it('says a sent bid waits for Revise', () => {
    expect(notInUseLockedWords('Jul 7')).toBe('Sent Jul 7. Press Revise on Pricing to use one.')
    expect(notInUseLockedWords(null)).toBe('Sent. Press Revise on Pricing to use one.')
  })
})
