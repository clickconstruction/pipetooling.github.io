import { describe, expect, it } from 'vitest'
import { buildPayPeople, nothingOwedWords, payPeopleSections, payPersonLastHow, payPersonSheetsWords, type PayPeopleSheet } from './payPeople'

const sheet = (over: Partial<PayPeopleSheet> & Pick<PayPeopleSheet, 'key'>): PayPeopleSheet => ({ name: over.key, crew: false, agreed: 0, balance: 0, payments: [], ...over })

describe('buildPayPeople', () => {
  it('makes one row a person and sums what was agreed, paid, back-charged, open and over', () => {
    const people = buildPayPeople([
      sheet({ key: 'marek', name: 'Marek Dvorak', agreed: 1000, balance: 0, payments: [{ amount: 950, payment_date: '2026-11-13', method: 'zelle' }, { amount: -50 }] }),
      sheet({ key: 'marek', name: 'Marek Dvorak', agreed: 600, balance: 100, payments: [{ amount: 500, payment_date: '2026-12-18', method: 'zelle' }] }),
      sheet({ key: 'garza', name: 'Garza Heating', agreed: 400, balance: -400, payments: [{ amount: 400, payment_date: '2026-08-13', method: 'other' }, { amount: 400, payment_date: '2026-08-14' }] }),
    ])
    expect(people).toHaveLength(2)
    expect(people[0]).toMatchObject({ key: 'marek', sheets: 2, agreed: 1600, paid: 1450, backcharged: 50, owed: 100, over: 0 })
    expect(people[1]).toMatchObject({ key: 'garza', sheets: 1, agreed: 400, paid: 800, owed: 0, over: 400 })
  })

  it('reads the last payment as everything sent on the newest day, across sheets', () => {
    const [p] = buildPayPeople([
      sheet({ key: 'marek', payments: [{ amount: 100, payment_date: '2026-12-23', method: 'zelle' }, { amount: 1000, payment_date: '2026-12-18', method: 'zelle' }] }),
      sheet({ key: 'marek', payments: [{ amount: 1032, payment_date: '2026-12-23', method: 'zelle' }] }),
    ])
    expect(p!.last).toEqual({ ymd: '2026-12-23', recorded: false, amount: 1132, how: 'Zelle' })
    expect(payPersonLastHow(p!.last!)).toBe('by Zelle')
  })

  it('names no way of paying when the day mixed two', () => {
    const [p] = buildPayPeople([sheet({ key: 'a', payments: [{ amount: 100, payment_date: '2026-12-23', method: 'zelle' }, { amount: 50, payment_date: '2026-12-23', method: 'cash' }] })])
    expect(p!.last).toMatchObject({ amount: 150, how: '' })
    expect(payPersonLastHow(p!.last!)).toBe('')
  })

  it('falls back to the day a payment was recorded and says so', () => {
    const [p] = buildPayPeople([sheet({ key: 'a', payments: [{ amount: 100, created_at: '2026-05-19T22:55:43Z' }] })])
    expect(p!.last).toMatchObject({ ymd: '2026-05-19', recorded: true, amount: 100 })
  })

  it('leaves out crew pay, and never counts a payment from a kept credit as money sent', () => {
    const people = buildPayPeople([
      sheet({ key: 'crew', crew: true, agreed: 500, balance: 500 }),
      sheet({ key: 'a', agreed: 300, balance: 0, payments: [{ amount: 200, payment_date: '2026-10-01', method: 'check' }, { amount: 100, payment_date: '2026-10-09', method: 'credit' }] }),
    ])
    expect(people.map((p) => p.key)).toEqual(['a'])
    expect(people[0]).toMatchObject({ paid: 200 })
    expect(people[0]!.last).toMatchObject({ ymd: '2026-10-01', amount: 200, how: 'Check' })
  })

  it('has no last payment for a person nothing was sent to', () => {
    expect(buildPayPeople([sheet({ key: 'a', agreed: 900, balance: 900 })])[0]!.last).toBeNull()
  })
})

describe('payPeopleSections', () => {
  const people = buildPayPeople([
    sheet({ key: 'owed', agreed: 500, balance: 500 }),
    sheet({ key: 'old', name: 'Old', agreed: 100, balance: 0, payments: [{ amount: 100, payment_date: '2026-03-01' }] }),
    sheet({ key: 'new', name: 'New', agreed: 100, balance: 0, payments: [{ amount: 100, payment_date: '2026-12-01' }] }),
    sheet({ key: 'over', agreed: 100, balance: -20, payments: [{ amount: 120, payment_date: '2026-06-01' }] }),
    sheet({ key: 'both', agreed: 100, balance: -5, payments: [{ amount: 105, payment_date: '2026-06-02' }] }),
    sheet({ key: 'both', agreed: 300, balance: 300 }),
  ])
  const s = payPeopleSections(people)

  it('lists the overpaid, the biggest first, even one who is owed on another sheet', () => {
    expect(s.overpaid.map((p) => p.key)).toEqual(['over', 'both'])
  })

  it('lists the paid up, the most lately paid first, and nobody who is owed or over', () => {
    expect(s.paidUp.map((p) => p.key)).toEqual(['new', 'old'])
  })
})

describe('the words', () => {
  it('counts sheets', () => {
    expect(payPersonSheetsWords({ sheets: 1 })).toBe('1 sheet')
    expect(payPersonSheetsWords({ sheets: 38 })).toBe('38 sheets')
  })

  it('answers a search that finds people and nobody owed', () => {
    expect(nothingOwedWords([])).toBeNull()
    expect(nothingOwedWords([{ name: 'Marek Dvorak' }])).toBe('Nothing is owed to Marek Dvorak.')
    expect(nothingOwedWords([{ name: 'A' }, { name: 'B' }, { name: 'C' }])).toBe('Nothing is owed to the 3 people this search finds.')
  })
})
