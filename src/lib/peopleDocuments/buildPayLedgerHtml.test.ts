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
