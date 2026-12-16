import { describe, expect, it } from 'vitest'
import { demandBillChipName } from './demandBillChip'

describe('the name of a bill on the Demand letter tab (finding 1024)', () => {
  it('reads by the number the customer saw when the bill has one', () => {
    expect(demandBillChipName('INV-0042', 0)).toBe('#INV-0042')
    expect(demandBillChipName('#INV-0042', 3)).toBe('#INV-0042')
  })

  it('names a bill made outside Stripe as the rest of the app does: its order plus one', () => {
    expect(demandBillChipName(null, 0)).toBe('Bill 1')
    expect(demandBillChipName('', 1)).toBe('Bill 2')
    expect(demandBillChipName('  ', 4)).toBe('Bill 5')
  })

  it('says Bill alone when the order is not known', () => {
    expect(demandBillChipName(undefined, null)).toBe('Bill')
    expect(demandBillChipName(undefined, Number.NaN)).toBe('Bill')
  })
})
