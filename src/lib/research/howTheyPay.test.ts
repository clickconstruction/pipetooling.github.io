import { describe, expect, it } from 'vitest'
import type { PaySpeedData } from '../jobs/billedExpectedPay'
import { plainSentence } from '../valuesInPlace'
import { answerBook } from './builderAnswers'
import { ownPace, payRead, payWords, type PayRead } from './howTheyPay'
import type { NameAnswerRow } from './nameAnswers'

// Every name and number here is made up.
const customers = [
  { id: 'c1', name: 'Ridgeway Builders' },
  { id: 'c2', name: 'RIDGEWAY BUILDERS' },
  { id: 'c3', name: 'Halden Commercial' },
  { id: 'c4', name: 'Juniper Ridge Partners' },
]

function answer(over: Partial<NameAnswerRow>): NameAnswerRow {
  return { id: 'a1', builder_key: 'ridgewaybuilders', customer_id: 'c3', answer: 'works_for', scope: 'all', permit_id: null, name: 'Ridgeway Builders', answered_by: 'u1', answered_at: '2026-11-01T15:00:00Z', ...over }
}

function speeds(over: Partial<PaySpeedData> = {}): PaySpeedData {
  return { company: { medianDays: 30, samples: 400 }, customers: {}, segments: { residential: null, commercial: null }, customerTypes: {}, receipts: {}, quality: null, ...over }
}

const say = (read: PayRead | null) => {
  const words = payWords(read)
  return words == null ? null : plainSentence(words)
}

describe('ownPace', () => {
  it("reads the customer's row that stands on the most payments", () => {
    const pay = speeds({ customers: { c1: { medianDays: 60, samples: 1 }, c2: { medianDays: 41, samples: 3 } } })
    expect(ownPace({ ids: ['c1', 'c2'] }, pay)).toEqual({ medianDays: 41, samples: 3 })
  })

  it('answers null with no payment, and with no read', () => {
    expect(ownPace({ ids: ['c1'] }, speeds())).toBeNull()
    expect(ownPace({ ids: ['c1'] }, speeds({ customers: { c1: { medianDays: 12, samples: 0 } } }))).toBeNull()
    expect(ownPace({ ids: ['c1'] }, null)).toBeNull()
  })
})

describe('payRead', () => {
  it('reads the customers of the same keyed name as one payer', () => {
    const book = answerBook([], customers)
    const read = payRead(['ridgewaybuilders'], book, speeds({ customers: { c2: { medianDays: 41, samples: 3 } } }))
    expect(read.payers).toEqual([{ name: 'Ridgeway Builders', sameName: true, days: 41, payments: 3 }])
    expect(read.everyone).toEqual({ medianDays: 30, samples: 400 })
    expect(read.customer).toBe(true)
  })

  it('reads a customer the name is tied to after the same name, the newest tie first', () => {
    const book = answerBook([answer({}), answer({ id: 'a2', customer_id: 'c4', answered_at: '2026-11-05T15:00:00Z' })], customers)
    const pay = speeds({ customers: { c1: { medianDays: 20, samples: 2 }, c3: { medianDays: 55, samples: 4 }, c4: { medianDays: 70, samples: 1 } } })
    expect(payRead(['ridgewaybuilders'], book, pay).payers.map((p) => [p.name, p.sameName, p.days])).toEqual([
      ['Ridgeway Builders', true, 20],
      ['Juniper Ridge Partners', false, 70],
      ['Halden Commercial', false, 55],
    ])
  })

  it('leaves out a payer with no payment of its own, and borrows no pace', () => {
    const book = answerBook([answer({})], customers)
    const read = payRead(['ridgewaybuilders'], book, speeds())
    expect(read.payers).toEqual([])
    // Still a customer of ours: the note may say it found no payment.
    expect(read.customer).toBe(true)
    expect(say(read)).toBeNull()
  })

  it('leaves out a tie someone took back', () => {
    const book = answerBook([answer({}), answer({ id: 'a2', answer: 'someone_else', answered_at: '2026-11-05T15:00:00Z' })], customers)
    expect(payRead(['ridgewaybuilders'], book, speeds({ customers: { c3: { medianDays: 55, samples: 4 } } })).payers).toEqual([])
  })

  it('reads nothing for a name that is no customer and has no tie, or with no pay read', () => {
    const book = answerBook([], customers)
    const stranger = payRead(['caldercontracting'], book, speeds({ customers: { c1: { medianDays: 20, samples: 2 } } }))
    expect(stranger.payers).toEqual([])
    expect(stranger.customer).toBe(false)
    expect(payRead(['ridgewaybuilders'], book, null)).toEqual({ payers: [], everyone: null, customer: true })
    // A name known only by a tie is a customer too.
    expect(payRead(['caldercontracting'], answerBook([answer({ builder_key: 'caldercontracting' })], customers), speeds()).customer).toBe(true)
  })
})

describe('payWords', () => {
  it("says the name's own pace, and how all our payers pay", () => {
    expect(say({ payers: [{ name: 'Ridgeway Builders', sameName: true, days: 41, payments: 3 }], everyone: { medianDays: 30, samples: 400 } })).toBe('They pay in about 41 days, over 3 payments. All our payers together pay in about 30 days.')
  })

  it('says one day and one payment in the singular', () => {
    expect(say({ payers: [{ name: 'Ridgeway Builders', sameName: true, days: 1, payments: 1 }], everyone: null })).toBe('They pay in about 1 day, over 1 payment.')
  })

  it('names a customer the name works for', () => {
    expect(say({ payers: [{ name: 'Halden Commercial', sameName: false, days: 55, payments: 4 }], everyone: null })).toBe('They work for Halden Commercial, who pays in about 55 days, over 4 payments.')
  })

  it('says two payers and no more', () => {
    const payers = [
      { name: 'Ridgeway Builders', sameName: true, days: 20, payments: 2 },
      { name: 'Juniper Ridge Partners', sameName: false, days: 70, payments: 1 },
      { name: 'Halden Commercial', sameName: false, days: 55, payments: 4 },
    ]
    expect(say({ payers, everyone: null })).toBe('They pay in about 20 days, over 2 payments. They work for Juniper Ridge Partners, who pays in about 70 days, over 1 payment.')
    expect(say({ payers: payers.slice(1), everyone: null })).toBe('They work for Juniper Ridge Partners, who pays in about 70 days, over 1 payment. They also work for Halden Commercial, who pays in about 55 days, over 4 payments.')
  })

  it('marks each value', () => {
    expect(payWords({ payers: [{ name: 'Halden Commercial', sameName: false, days: 55, payments: 4 }], everyone: { medianDays: 30, samples: 9 } })).toBe(
      'They work for ⟪payer|Halden Commercial⟫, who pays in about ⟪days|55⟫ days, over ⟪payments|4⟫ payments. All our payers together pay in about ⟪everyone_days|30⟫ days.',
    )
  })

  it('says nothing with no payer', () => {
    expect(say(null)).toBeNull()
    expect(say({ payers: [], everyone: { medianDays: 30, samples: 400 } })).toBeNull()
  })
})
