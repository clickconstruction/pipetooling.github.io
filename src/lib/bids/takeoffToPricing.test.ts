import { describe, expect, it } from 'vitest'
import { combinedMaterials } from './bidMaterials'
import { effectiveBidTaxRate } from './bidTaxRate'
import { scenarioPricingRows } from './scenarioPricingRows'

describe('Takeoffs to Pricing', () => {
  it.each([
    [null, 8.25, 6.332625, 151.983],
    [0, 8.25, 5.85, 140.4],
    [5, 8.25, 6.1425, 147.42],
  ] as const)('keeps the saved part price when the bid rate is %s', (own, company, unitCost, total) => {
    const line = Object.freeze({ count_row_id: 'run', part_id: 'pipe', quantity: 1, unit_price: 5.85 })
    const materials = combinedMaterials([line], new Map([['run', 24]]))
    const { rows } = scenarioPricingRows({
      scenarioId: 'base',
      countRows: [{ id: 'run', fixture: 'Cold water pipe', count: 24 }],
      entries: [{ id: 'sale', total_price: 120 }],
      assignments: [{ count_row_id: 'run', price_book_entry_id: 'sale', price_book_version_id: 'base', is_fixed_price: false, unit_price_override: null }],
      customPrices: [],
      costs: {
        laborRows: [], laborRate: 50, totalMaterials: materials.total,
        taxPercent: effectiveBidTaxRate(own, company).pct,
        materialsFromTakeoffByCountRowId: materials.byCountRowId,
      },
    })
    const row = rows[0]!
    expect(row.materialsBeforeTax).toBeCloseTo(140.40, 8)
    expect(row.cost / row.count).toBeCloseTo(unitCost, 8)
    expect(row.cost).toBeCloseTo(total, 8)
    expect(row.revenue).toBe(2880)
    if (own === null) {
      expect((row.revenue - row.cost).toFixed(2)).toBe('2728.02')
      expect(Math.round(row.marginPct!)).toBe(95)
    }
    expect(line.unit_price).toBe(5.85)
  })
})
