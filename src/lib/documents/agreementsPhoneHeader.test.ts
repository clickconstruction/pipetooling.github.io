import { describe, expect, it } from 'vitest'
import { AGREEMENTS_OPENING_PICKS, agreementsFiltersLabel, agreementsFiltersName, agreementsFiltersOn, agreementsListLine } from './agreementsPhoneHeader'

describe('the Agreements header on a phone: the filters press and the line over the list', () => {
  it('counts the picks that are away from what the list opens on', () => {
    expect(agreementsFiltersOn(AGREEMENTS_OPENING_PICKS)).toBe(0)
    expect(agreementsFiltersOn({ kind: 'all', state: 'waiting', byAddress: false })).toBe(1)
    expect(agreementsFiltersOn({ kind: 'all', state: 'live', byAddress: true })).toBe(1)
    expect(agreementsFiltersOn({ kind: 'warranty' as never, state: 'signed', byAddress: true })).toBe(3)
  })

  it('shows the count on the press, and says it to a screen reader', () => {
    expect(agreementsFiltersLabel(0)).toBe('Filters')
    expect(agreementsFiltersLabel(2)).toBe('Filters · 2')
    expect(agreementsFiltersName(0)).toBe('Filters, none on')
    expect(agreementsFiltersName(2)).toBe('Filters, 2 on')
  })

  it('says in words what the list shows', () => {
    expect(agreementsListLine({ count: '70 agreements', kindLabel: null, stateLabel: 'Sent and signed', sortLabel: 'Newest first' })).toBe('70 agreements · Sent and signed · Newest first')
    expect(agreementsListLine({ count: '12 agreements', kindLabel: 'Warranties', stateLabel: 'Signed', sortLabel: 'By address' })).toBe('12 agreements · Warranties · Signed · By address')
    // The list has not read yet: the picks alone.
    expect(agreementsListLine({ count: '', kindLabel: null, stateLabel: 'Sent and signed', sortLabel: 'Newest first' })).toBe('Sent and signed · Newest first')
  })
})
