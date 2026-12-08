import { describe, expect, it } from 'vitest'
import { contractSummaryRows, isSignedChangeOrder, originalContractCents, previousChangeOrdersLabel, summarizeChangeOrderContract, withThisChange } from './changeOrderContract'

describe('originalContractCents', () => {
  it('the agreed price wins over the bid value', () => {
    expect(originalContractCents({ agreed_value: 52000, bid_value: 48000 })).toBe(5200000)
  })

  it('falls back to the bid value, and reads a number kept as text', () => {
    expect(originalContractCents({ agreed_value: null, bid_value: '48000.50' })).toBe(4800050)
  })

  it('a bid with neither has no contract price', () => {
    expect(originalContractCents({ agreed_value: null, bid_value: null })).toBeNull()
  })
})

describe('summarizeChangeOrderContract', () => {
  const bid = { agreed_value: 50000, bid_value: 50000 }

  it('only signed change orders move the price; every one written moves the number', () => {
    const s = summarizeChangeOrderContract({
      bid,
      prior: [
        { status: 'customer_accepted', total_cents: 245000 },
        { status: 'customer_accepted', total_cents: -39000 },
        { status: 'sent', total_cents: 900000 },
        { status: 'draft', total_cents: 100 },
      ],
      thisCents: 3251939,
    })
    expect(s.previousCents).toBe(206000)
    expect(s.previousCount).toBe(2)
    expect(s.number).toBe(5)
    expect(s.revisedCents).toBe(5000000 + 206000 + 3251939)
  })

  it('the first change order on a bid is number 1', () => {
    expect(summarizeChangeOrderContract({ bid, prior: [], thisCents: 0 }).number).toBe(1)
  })

  it('no revised price while this change or the original is unknown', () => {
    expect(summarizeChangeOrderContract({ bid, prior: [], thisCents: null }).revisedCents).toBeNull()
    expect(summarizeChangeOrderContract({ bid: {}, prior: [], thisCents: 100 }).revisedCents).toBeNull()
  })

  it('names what counts as signed', () => {
    expect(isSignedChangeOrder({ status: 'customer_accepted', total_cents: 1 })).toBe(true)
    expect(isSignedChangeOrder({ status: 'sent', total_cents: 1 })).toBe(false)
  })

  it('the label carries its count', () => {
    expect(previousChangeOrdersLabel(0)).toBe('Earlier signed change orders (0)')
    expect(previousChangeOrdersLabel(1)).toBe('Earlier signed change orders (1)')
  })

  it('setting this change works the revised price out again', () => {
    const s = summarizeChangeOrderContract({ bid, prior: [{ status: 'customer_accepted', total_cents: 100000 }], thisCents: null })
    expect(withThisChange(s, -25000).revisedCents).toBe(5000000 + 100000 - 25000)
    expect(withThisChange(s, null).revisedCents).toBeNull()
  })

  it('the rows read in the order they add up, the revised price last', () => {
    const rows = contractSummaryRows(summarizeChangeOrderContract({ bid, prior: [], thisCents: 250000 }))
    expect(rows.map((r) => r.label)).toEqual(['Original contract price', 'Earlier signed change orders (0)', 'This change order', 'Revised contract price'])
    expect(rows.map((r) => r.cents)).toEqual([5000000, 0, 250000, 5250000])
    expect(rows[3]!.total).toBe(true)
  })
})
