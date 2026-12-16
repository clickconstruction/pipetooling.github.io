import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { plainWordsFailures } from '../plainWords'
import { fundsConfirmedNow, fundsConfirmedWords, fundsForPayment, payoffFieldsPatch, payoffNote, readFundsConfirmed } from './lienPayoffFields'

// Every name and day here is made up.
const FUNDS = { by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'called the bank, the funds are good' }

describe('payoffNote', () => {
  it('reads the two facts off the affidavit row, and nothing from a row that holds none', () => {
    expect(payoffNote({ releaseAskedYmd: '2026-11-24', fundsConfirmed: FUNDS, other: 1 })).toEqual({ askedYmd: '2026-11-24', funds: FUNDS })
    expect(payoffNote({})).toEqual({ askedYmd: '', funds: null })
    expect(payoffNote(null)).toEqual({ askedYmd: '', funds: null })
    expect(payoffNote('fields')).toEqual({ askedYmd: '', funds: null })
  })

  it('drops a day that is not a day, and a confirmation with no time', () => {
    expect(payoffNote({ releaseAskedYmd: 'Nov 24', fundsConfirmed: { by: 'u1', name: 'Alex' } })).toEqual({ askedYmd: '', funds: null })
    expect(readFundsConfirmed({ at: '2026-11-26T15:04:00Z' })).toEqual({ by: '', name: '', at: '2026-11-26T15:04:00Z', note: '' })
  })
})

describe('payoffFieldsPatch', () => {
  it('puts the day and the confirmation on the row and keeps every other field', () => {
    const out = payoffFieldsPatch({ claimAmount: '7420', releasesFilingId: 'x' }, { askedYmd: '2026-11-24', funds: FUNDS })
    expect(out).toEqual({ claimAmount: '7420', releasesFilingId: 'x', releaseAskedYmd: '2026-11-24', fundsConfirmed: FUNDS })
  })

  it('takes a fact off with an empty day or a null confirmation, and leaves a fact out of the change alone', () => {
    const row = { releaseAskedYmd: '2026-11-24', fundsConfirmed: FUNDS }
    expect(payoffFieldsPatch(row, { askedYmd: '' })).toEqual({ fundsConfirmed: FUNDS })
    expect(payoffFieldsPatch(row, { funds: null })).toEqual({ releaseAskedYmd: '2026-11-24' })
    expect(payoffFieldsPatch(row, {})).toEqual(row)
    expect(payoffFieldsPatch(undefined, { askedYmd: '2026-11-24' })).toEqual({ releaseAskedYmd: '2026-11-24' })
  })

  it('keeps only the four parts of a confirmation', () => {
    const out = payoffFieldsPatch({}, { funds: { ...FUNDS, extra: 1 } as typeof FUNDS })
    expect(out.fundsConfirmed).toEqual(FUNDS)
  })

  it('keeps the payment a confirmation names, and reads it back (finding 1007)', () => {
    const named = fundsConfirmedNow({ id: 'u1', name: 'Alex Rivera' }, 'called the bank, the funds are good', FUNDS.at, 'p1')
    expect(named).toEqual({ ...FUNDS, paymentId: 'p1' })
    const out = payoffFieldsPatch({}, { funds: named })
    expect(out.fundsConfirmed).toEqual({ ...FUNDS, paymentId: 'p1' })
    expect(payoffNote(out).funds).toEqual({ ...FUNDS, paymentId: 'p1' })
    // A confirmation kept before the payment was named reads back with none.
    expect(readFundsConfirmed(FUNDS)).toEqual(FUNDS)
  })
})

describe('the press and its words', () => {
  it('makes a confirmation from who pressed, what the bank said and when', () => {
    expect(fundsConfirmedNow({ id: 'u1', name: ' Alex Rivera ' }, '  the funds are good ', '2026-11-26T15:04:00Z')).toEqual({ by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'the funds are good' })
  })

  it('says who confirmed the funds and on what day, in plain words, with a fallback name', () => {
    const words = fundsConfirmedWords(FUNDS)
    expect(plainSentence(words)).toBe('Alex Rivera confirmed the funds Nov 26.')
    expect(plainSentence(fundsConfirmedWords({ ...FUNDS, name: '' }))).toBe('A leader confirmed the funds Nov 26.')
    expect(plainWordsFailures(plainSentence(words))).toEqual([])
  })
})

describe('fundsForPayment (finding 1007): the bank spoke of one check', () => {
  const NAMED = { ...FUNDS, paymentId: 'p1' }

  it('counts a named confirmation for its own payment and for no other', () => {
    expect(fundsForPayment(NAMED, { id: 'p1', paid_on: '2026-11-24' })).toBe(NAMED)
    // The check was taken off and another recorded: the word about the first says nothing of the second.
    expect(fundsForPayment(NAMED, { id: 'p2', paid_on: '2026-11-24' })).toBeNull()
    // The payment is gone and the job keeps none.
    expect(fundsForPayment(NAMED, null)).toBeNull()
    // A row read without its id cannot be the payment named.
    expect(fundsForPayment(NAMED, { paid_on: '2026-11-24' })).toBeNull()
  })

  it('counts an older confirmation, which names none, only for a payment dated on or before its day', () => {
    expect(fundsForPayment(FUNDS, { id: 'p1', paid_on: '2026-11-24' })).toBe(FUNDS)
    expect(fundsForPayment(FUNDS, { id: 'p1', paid_on: '2026-11-26' })).toBe(FUNDS)
    // A check dated after the word was given: the bank cannot have spoken of it.
    expect(fundsForPayment(FUNDS, { id: 'p2', paid_on: '2026-11-27' })).toBeNull()
    expect(fundsForPayment(FUNDS, { id: 'p2', paid_on: null })).toBeNull()
  })

  it('reads the confirmation’s day in the company’s time zone', () => {
    // 03:00 UTC on Nov 27 is still the evening of Nov 26 in the office.
    const late = { ...FUNDS, at: '2026-11-27T03:00:00Z' }
    expect(fundsForPayment(late, { paid_on: '2026-11-26' })).toBe(late)
    expect(fundsForPayment(late, { paid_on: '2026-11-27' })).toBeNull()
  })

  it('is null with no confirmation', () => {
    expect(fundsForPayment(null, { id: 'p1', paid_on: '2026-11-24' })).toBeNull()
    expect(fundsForPayment(undefined, null)).toBeNull()
  })
})
