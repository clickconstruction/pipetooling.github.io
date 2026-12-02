/**
 * The words of the window that asks before a payment is deleted (punch list #481, finding 807). Every name and
 * amount here is made up.
 */
import { describe, expect, it } from 'vitest'
import { confirmOpensOn } from '../confirmDialogPress'
import { PAY_STUB_PAYMENT_DELETE_LABEL, payStubPaymentDeleteAsk, paymentDayWords, payWeekWords } from './payStubPaymentDeleteAsk'

/** Noon by this machine's own clock, so the local day is the day written, in any time zone. */
const localNoon = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).toISOString()

describe('payWeekWords', () => {
  it('writes a week inside one year with the year once', () => {
    expect(payWeekWords('2026-07-19', '2026-07-25')).toBe('Jul 19 to Jul 25, 2026')
  })

  it('writes a week across two months', () => {
    expect(payWeekWords('2026-06-28', '2026-07-04')).toBe('Jun 28 to Jul 4, 2026')
  })

  it('names both years when the week crosses a new year', () => {
    expect(payWeekWords('2026-12-27', '2027-01-02')).toBe('Dec 27, 2026 to Jan 2, 2027')
  })

  it('writes the one day it can read, and nothing when it can read neither', () => {
    expect(payWeekWords('2026-07-19', '')).toBe('Jul 19, 2026')
    expect(payWeekWords(null, '2026-07-25')).toBe('Jul 25, 2026')
    expect(payWeekWords('', undefined)).toBe('')
    expect(payWeekWords('not a day', '2026-13-40')).toBe('')
  })

  it('refuses a day the month does not have', () => {
    expect(payWeekWords('2026-02-30', '2026-02-31')).toBe('')
    expect(payWeekWords('2028-02-29', '2028-03-06')).toBe('Feb 29 to Mar 6, 2028')
  })
})

describe('paymentDayWords', () => {
  it('writes the local calendar day of the payment', () => {
    expect(paymentDayWords(localNoon(2026, 7, 28))).toBe('Jul 28, 2026')
    expect(paymentDayWords(localNoon(2027, 1, 2))).toBe('Jan 2, 2027')
  })

  it('writes nothing for a time it cannot read', () => {
    expect(paymentDayWords(null)).toBe('')
    expect(paymentDayWords('')).toBe('')
    expect(paymentDayWords('yesterday afternoon')).toBe('')
  })
})

describe('payStubPaymentDeleteAsk', () => {
  const ask = payStubPaymentDeleteAsk({
    amount: 250,
    paidAt: localNoon(2026, 7, 28),
    personName: '  Ada Example ',
    periodStart: '2026-07-19',
    periodEnd: '2026-07-25',
  })

  it('names the amount, the day paid, the person and the week', () => {
    expect(ask.title).toBe('Delete this payment?')
    expect(ask.message).toBe(
      'This deletes the $250.00 payment of Jul 28, 2026 to Ada Example. It was for the week of Jul 19 to Jul 25, 2026. The pay report stays. Its balance goes up by $250.00. To put the payment back, record it again.',
    )
  })

  it('names the act on its button, never OK', () => {
    expect(ask.confirmLabel).toBe('Delete payment')
    expect(ask.confirmLabel).toBe(PAY_STUB_PAYMENT_DELETE_LABEL)
  })

  it('is red, so the window opens on Cancel and a stray Enter keeps the payment', () => {
    expect(ask.danger).toBe(true)
    expect(confirmOpensOn(ask)).toBe('cancel')
  })

  it('writes cents and thousands as the screen does', () => {
    const big = payStubPaymentDeleteAsk({ amount: 1234.5, paidAt: null, personName: 'Ben Example', periodStart: '2026-07-19', periodEnd: '2026-07-25' })
    expect(big.message).toContain('This deletes the $1,234.50 payment to Ben Example. It was for the week of Jul 19 to Jul 25, 2026.')
    expect(big.message).toContain('Its balance goes up by $1,234.50.')
  })

  it('leaves out what it cannot read and still asks', () => {
    const bare = payStubPaymentDeleteAsk({ amount: 40, paidAt: 'no time', personName: '   ', periodStart: null, periodEnd: undefined })
    expect(bare.message).toBe('This deletes the $40.00 payment. The pay report stays. Its balance goes up by $40.00. To put the payment back, record it again.')
    expect(bare.confirmLabel).toBe('Delete payment')
  })

  it('reads an amount that is not a number as zero and never writes NaN', () => {
    const odd = payStubPaymentDeleteAsk({ amount: Number.NaN, paidAt: null, personName: 'Cy Sample', periodStart: '2026-07-19', periodEnd: '2026-07-25' })
    expect(odd.message).not.toContain('NaN')
    expect(odd.message).toContain('$0.00')
  })

  it('keeps every sentence to twenty words or fewer', () => {
    for (const sentence of ask.message.split(/(?<=\.)\s+/)) {
      expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(20)
    }
  })
})
