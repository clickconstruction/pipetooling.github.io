/** Banking's row of sections looks again for its lit tab when the product, that product's tab or the role changes (finding 959). */
import { describe, expect, it } from 'vitest'
import { bankingSectionsLitKey } from './bankingSectionsLitKey'

const view = { product: 'mercury', mercuryTab: 'accounting', stripeTab: 'invoices', role: 'dev' }

describe('bankingSectionsLitKey', () => {
  it('changes with the lit tab of the open product', () => {
    expect(bankingSectionsLitKey({ ...view, mercuryTab: 'ledger' })).not.toBe(bankingSectionsLitKey(view))
  })

  it('does not change with the other product’s tab, which is not in the row', () => {
    expect(bankingSectionsLitKey({ ...view, stripeTab: 'payouts' })).toBe(bankingSectionsLitKey(view))
    expect(bankingSectionsLitKey({ ...view, product: 'stripe', mercuryTab: 'ledger' })).toBe(bankingSectionsLitKey({ ...view, product: 'stripe' }))
  })

  it('changes with the product', () => {
    expect(bankingSectionsLitKey({ ...view, product: 'stripe' })).not.toBe(bankingSectionsLitKey(view))
  })

  it('changes when the role lands, since the role adds tabs to the row', () => {
    expect(bankingSectionsLitKey({ ...view, role: null })).not.toBe(bankingSectionsLitKey(view))
  })
})
