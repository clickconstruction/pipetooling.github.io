import { describe, expect, it } from 'vitest'
import {
  costLineAmountCents,
  costLineQuantity,
  costLineUnitPriceCents,
  costLinesNetCents,
  costLinesToEstimateLines,
  formatCostLineQuantity,
  isBlankCostLine,
  newCostLine,
  notYetPricedText,
  pricedCostLines,
  sanitizeQuantityTyping,
  sanitizeUnitPriceTyping,
  toBePricedCostLines,
  toBePricedItemWords,
  unfinishedCostLines,
  type ChangeOrderCostLine,
} from './changeOrderLines'

const line = (p: Partial<ChangeOrderCostLine> = {}): ChangeOrderCostLine => ({ id: p.id ?? '1', item: p.item ?? '', quantity: p.quantity ?? '', unitPrice: p.unitPrice ?? '' })

describe('typing', () => {
  it('a quantity keeps digits and one point', () => {
    expect(sanitizeQuantityTyping('2 ea')).toBe('2')
    expect(sanitizeQuantityTyping('1.5.5')).toBe('1.55')
    expect(sanitizeQuantityTyping('-3')).toBe('3')
  })

  it('a unit price keeps a leading minus, drops $ and commas', () => {
    expect(sanitizeUnitPriceTyping('$15,617.00')).toBe('15617.00')
    expect(sanitizeUnitPriceTyping('−390')).toBe('-390')
    expect(sanitizeUnitPriceTyping('3-90')).toBe('390')
  })
})

describe('reading a line', () => {
  it('a blank quantity is 1; zero or junk is unreadable', () => {
    expect(costLineQuantity('')).toBe(1)
    expect(costLineQuantity('2')).toBe(2)
    expect(costLineQuantity('0')).toBeNull()
  })

  it('a blank price is no price yet, never $0', () => {
    expect(costLineUnitPriceCents('')).toBeNull()
    expect(costLineUnitPriceCents('-')).toBeNull()
    expect(costLineUnitPriceCents('0')).toBe(0)
    expect(costLineUnitPriceCents('4000')).toBe(400000)
    expect(costLineUnitPriceCents('-390.5')).toBe(-39050)
  })

  it('the amount is quantity times unit price, credits negative', () => {
    expect(costLineAmountCents(line({ quantity: '2', unitPrice: '15617' }))).toBe(3123400)
    expect(costLineAmountCents(line({ unitPrice: '-10999.99' }))).toBe(-1099999)
    expect(costLineAmountCents(line({ quantity: '2' }))).toBeNull()
  })

  it('a line with nothing typed is blank', () => {
    expect(isBlankCostLine(line())).toBe(true)
    expect(isBlankCostLine(line({ item: 'Tank' }))).toBe(false)
  })
})

describe('the lines together', () => {
  const lines: ChangeOrderCostLine[] = [
    line({ id: '1', item: 'Underground cistern tank', quantity: '2', unitPrice: '15617' }),
    line({ id: '2', item: 'Shipping and handling', unitPrice: '5700' }),
    line({ id: '3', item: 'Credit: vertical tank, deleted', unitPrice: '-10999.99' }),
    line({ id: '4', item: 'Larger excavator' }),
    line({ id: '5' }),
  ]

  it('priced lines are the ones with a readable amount, in order', () => {
    expect(pricedCostLines(lines).map((l) => l.item)).toEqual(['Underground cistern tank', 'Shipping and handling', 'Credit: vertical tank, deleted'])
  })

  it('the net is the signed sum', () => {
    expect(costLinesNetCents(lines)).toBe(3123400 + 570000 - 1099999)
  })

  it('a line with words and no price is unfinished; a blank one is not', () => {
    expect(unfinishedCostLines(lines).map((l) => l.id)).toEqual(['4'])
  })

  it('priced lines become the draft lines one for one', () => {
    expect(costLinesToEstimateLines(lines)).toEqual([
      { line_item: 'Underground cistern tank', description: '', quantity: 2, unit_price_cents: 1561700, amount_cents: 3123400 },
      { line_item: 'Shipping and handling', description: '', quantity: 1, unit_price_cents: 570000, amount_cents: 570000 },
      { line_item: 'Credit: vertical tank, deleted', description: '', quantity: 1, unit_price_cents: -1099999, amount_cents: -1099999 },
    ])
  })

  it('a priced line with no item still gets a name', () => {
    expect(costLinesToEstimateLines([line({ unitPrice: '50' })])[0]?.line_item).toBe('Line 1')
  })

  it('a new line takes an id no line holds', () => {
    expect(newCostLine(lines).id).toBe('6')
    expect(newCostLine([]).id).toBe('1')
  })

  it('a quantity prints without trailing zeros', () => {
    expect(formatCostLineQuantity(2)).toBe('2')
    expect(formatCostLineQuantity(1.5)).toBe('1.5')
  })
})

describe('items not yet priced', () => {
  const lines = [
    line({ id: '1', item: 'Tank', unitPrice: '100' }),
    line({ id: '2', item: 'Larger excavator' }),
    line({ id: '3', item: 'Bedding stone', quantity: '12' }),
    line({ id: '4', quantity: '3' }),
    line({ id: '5' }),
  ]

  it('a named line with no price is to be priced; a nameless or blank one is not', () => {
    expect(toBePricedCostLines(lines).map((l) => l.id)).toEqual(['2', '3'])
  })

  it('its words carry a quantity above 1', () => {
    expect(toBePricedItemWords(lines[1]!)).toBe('Larger excavator')
    expect(toBePricedItemWords(lines[2]!)).toBe('12 × Bedding stone')
  })

  it('the text lists them under their heading and says they are not in the amount', () => {
    expect(notYetPricedText(lines)).toBe(
      'Not yet priced\n- Larger excavator\n- 12 × Bedding stone\nThese items are not in the amount above. Each is priced in writing before that work starts.',
    )
    expect(notYetPricedText([lines[0]!])).toBe('')
  })
})
