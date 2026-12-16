// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { buildPayLedgerHtml, ledgerWeekLeftWords } from './buildPayLedgerHtml'
import { buildPayLedgerPaper } from '../people/payLedgerPaper'

const paper = buildPayLedgerPaper({
  stubs: [
    { id: 'w1', period_start: '2026-06-28', period_end: '2026-07-04', hours_total: 36, gross_pay: 648 },
    { id: 'w2', period_start: '2026-07-19', period_end: '2026-07-25', hours_total: 40, gross_pay: 720 },
  ],
  less: [
    { pay_stub_id: 'w1', description: 'Backcharge: Overnight loan <b>', amount: 648 },
    { pay_stub_id: 'w2', description: 'Advance: Payroll advance via Venmo', amount: 200 },
  ],
  additional: [],
  payments: [{ pay_stub_id: 'w2', amount: 350, paid_at: '2026-07-29T17:00:00Z', memo: 'secret office note', source_kind: 'cashapp', source_id: '#D-4KX2M7QPL' }],
  dayHours: [{ workDate: '2026-11-10', hours: 6 }],
  hourlyWage: 18,
  from: '2026-04-01',
  to: '2026-11-30',
  countFrom: '2026-04-01',
  paidDay: (iso) => iso.slice(0, 10),
})
const html = buildPayLedgerHtml({ paper, personName: 'Dana & Co', printedYmd: '2026-12-01' })
/** The page's words, with the style block and the tags taken away. */
function wordsOf(doc: string): string {
  const start = doc.indexOf('<body>')
  const el = document.createElement('div')
  el.innerHTML = doc.slice(start)
  return (el.textContent ?? '').split(/\s+/).join(' ')
}

describe('buildPayLedgerHtml', () => {
  const text = wordsOf(html)

  it('heads the page with the person, the range and the day it was printed', () => {
    expect(html).toContain('<h1>Pay ledger — Dana &amp; Co</h1>')
    expect(text).toContain('Apr 1, 2026 to Nov 30, 2026')
    expect(text).toContain('Printed Dec 1, 2026')
  })

  it('draws a week closed by a Less line alone, which the old Pay statement left out', () => {
    expect(text).toContain('Jun 28 – Jul 4 · 36 h')
    expect(text).toContain('Earned, 36 h at $18.00$648.00')
    expect(html).toContain('Less: Backcharge: Overnight loan &lt;b&gt;')
    expect(text).toContain('Closed$0.00')
  })

  it('draws each payment with how it was sent, and never its memo', () => {
    expect(text).toContain('Paid Jul 29 · Cash App #D-4KX2M7QPL−$350.00')
    expect(text).toContain('Still owed$170.00')
    expect(html).not.toContain('secret office note')
  })

  it('adds it up in the band and the box, and says what is outside the totals', () => {
    expect(text).toContain('Earned$1,368.00')
    expect(text).toContain('Taken out$848.00')
    expect(text).toContain('Earned on 2 weeks$1,368.00')
    expect(text).toContain('Taken out−$848.00')
    expect(text).toContain('Paid, 1 payment−$350.00')
    expect(text).toContain('Still owed on these weeks$170.00')
    expect(text).toContain('Hours not yet on a pay report: 1 week, 6 h, about $108.00. They are not in the totals above.')
    expect(text).toContain('Pay is counted from Apr 1, 2026. Anything earlier is not on this ledger.')
  })

  it('says so when no report falls in the dates', () => {
    const empty = buildPayLedgerHtml({ paper: { ...paper, weeks: [] }, personName: 'Dana', printedYmd: '2026-12-01' })
    expect(empty).toContain('These dates hold no pay report.')
    expect(empty).not.toContain('<table>')
  })

  it('names what is left on a week', () => {
    expect(ledgerWeekLeftWords({ state: 'closed' })).toBe('Closed')
    expect(ledgerWeekLeftWords({ state: 'owed' })).toBe('Still owed')
    expect(ledgerWeekLeftWords({ state: 'over' })).toBe('Paid past the week')
  })
})

describe('charges and credits on no pay report, in line', () => {
  // Made-up rows. `taken` is already the Less line on w1, so it is not drawn a second time.
  const args = {
    stubs: [
      { id: 'w1', period_start: '2026-06-28', period_end: '2026-07-04', hours_total: 36, gross_pay: 648 },
      { id: 'w2', period_start: '2026-07-19', period_end: '2026-07-25', hours_total: 40, gross_pay: 720 },
    ],
    less: [{ pay_stub_id: 'w1', description: 'Backcharge: Overnight loan', amount: 148 }],
    additional: [],
    payments: [{ pay_stub_id: 'w2', amount: 350, paid_at: '2026-07-29T17:00:00Z', memo: null }],
    dayHours: [],
    hourlyWage: 18,
    from: '2026-06-01',
    to: '2026-09-30',
    countFrom: '2026-04-01',
    paidDay: (iso: string) => iso.slice(0, 10),
  }
  const offsets = [
    { id: 'o1', type: 'damage', amount: 120.1, occurred_date: '2026-07-08', description: 'Cracked a tub <on> the made-up job' },
    { id: 'o2', type: 'backcharge', amount: 75.2, occurred_date: '2026-07-22', description: null },
    { id: 'o3', type: 'employee_credit', amount: 40, occurred_date: '2026-09-02', description: 'Bought fittings' },
    { id: 'o4', type: 'damage', amount: 30, occurred_date: '2026-05-11', description: 'Before the first date' },
    { id: 'taken', type: 'backcharge', amount: 148, occurred_date: '2026-06-30', description: 'Overnight loan', pay_stub_id: 'w1' },
  ]
  const doc = buildPayLedgerHtml({ paper: buildPayLedgerPaper({ ...args, offsets }), personName: 'Dana Example', printedYmd: '2026-12-02' })
  const text = wordsOf(doc)

  it('draws each one with its kind, its date, its amount and the words as written, marked as not yet taken', () => {
    expect(text).toContain('Damage · Jul 8−$120.10 Cracked a tub <on> the made-up job Not yet taken from pay')
    expect(doc).toContain('Cracked a tub &lt;on&gt; the made-up job')
    expect(text).toContain('Back-charge · Jul 22−$75.20 Not yet taken from pay')
    expect(text).toContain('Credit · Sep 2$40.00 Bought fittings Not yet paid')
  })

  it('stands each where its date falls among the weeks', () => {
    const at = (words: string) => text.indexOf(words)
    const order = [at('Brought forward'), at('Jun 28 – Jul 4'), at('Damage · Jul 8'), at('Jul 19 – Jul 25'), at('Back-charge · Jul 22'), at('Credit · Sep 2')]
    expect(order.every((n) => n >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('carries one dated before the first date in as Brought forward', () => {
    expect(text).toContain('Brought forward−$30.00 One charge or credit dated before Jun 1, 2026, on no pay report yet')
    expect(text).not.toContain('Before the first date')
  })

  it('never draws a charge twice: one taken from a week is that week’s Less line alone', () => {
    expect(text.split('Overnight loan').length - 1).toBe(1)
    expect(text).toContain('Less: Backcharge: Overnight loan−$148.00')
  })

  it('goes on in the box from what the weeks owe to each kind, and ends on the balance', () => {
    // Weeks: 648 − 148 = 500 left on w1, 720 − 350 = 370 left on w2. Open: −150.10 damage, −75.20 back-charge, +40 credit.
    expect(text).toContain('Still owed on these weeks$870.00')
    expect(text).toContain('Damage, 2 not yet taken from pay−$150.10')
    expect(text).toContain('Back-charge, 1 not yet taken from pay−$75.20')
    expect(text).toContain('Credit, 1 not yet paid$40.00')
    expect(text).toContain('Balance, still owed$684.70')
    expect(text.lastIndexOf('Balance, still owed$684.70')).toBeGreaterThan(text.indexOf('Credit, 1 not yet paid'))
  })

  it('says so in the band and the foot', () => {
    expect(text).toContain('Taken out$148.00')
    expect(text).toContain('Owed on these weeks$870.00')
    expect(text).toContain('On no pay report−$185.30')
    expect(text).toContain('A line marked not yet taken from pay, or not yet paid, sits on no pay report. It is in the balance.')
    expect(text).toContain('Hours and pay reports before that are not on this ledger.')
  })

  it('says owed back when the charges are more than the weeks owe', () => {
    const under = wordsOf(buildPayLedgerHtml({ paper: buildPayLedgerPaper({ ...args, offsets: [{ id: 'big', type: 'damage', amount: 1000, occurred_date: '2026-07-08', description: null }] }), personName: 'Dana Example', printedYmd: '2026-12-02' }))
    expect(under).toContain('Balance, owed back$130.00')
  })

  it('draws the open ones for dates that hold no pay report', () => {
    const none = wordsOf(buildPayLedgerHtml({ paper: buildPayLedgerPaper({ ...args, stubs: [], less: [], payments: [], offsets }), personName: 'Dana Example', printedYmd: '2026-12-02' }))
    expect(none).toContain('Damage · Jul 8−$120.10')
    expect(none).toContain('These dates hold no pay report.')
    expect(none).toContain('Balance, owed back$185.30')
  })

  it('is the paper as it was for a person with nothing open, or when handed no offsets', () => {
    const plain = buildPayLedgerHtml({ paper: buildPayLedgerPaper(args), personName: 'Dana Example', printedYmd: '2026-12-02' })
    expect(buildPayLedgerHtml({ paper: buildPayLedgerPaper({ ...args, offsets: [] }), personName: 'Dana Example', printedYmd: '2026-12-02' })).toBe(plain)
    expect(buildPayLedgerHtml({ paper: buildPayLedgerPaper({ ...args, offsets: [offsets[4]!] }), personName: 'Dana Example', printedYmd: '2026-12-02' })).toBe(plain)
    expect(wordsOf(plain)).not.toContain('Balance')
    expect(wordsOf(plain)).toContain('Anything earlier is not on this ledger.')
  })
})
