import { describe, expect, it } from 'vitest'
import { buildLedgerPaperOffReport, buildPayLedgerPaper, ledgerBalanceWords, ledgerOffKindWords, ledgerOffMarkWords, ledgerPaperSequence, defaultLedgerRange, earnedLineWords, ledgerDayWords, ledgerRangeCheck, ledgerUnreportedWords, paymentSentWords } from './payLedgerPaper'

const paidDay = (iso: string) => iso.slice(0, 10)
const stubs = [
  { id: 'w1', period_start: '2026-06-28', period_end: '2026-07-04', hours_total: 36, gross_pay: 648 },
  { id: 'w2', period_start: '2026-07-19', period_end: '2026-07-25', hours_total: 40, gross_pay: 720 },
  { id: 'w3', period_start: '2026-08-30', period_end: '2026-09-05', hours_total: 45, gross_pay: 810 },
  { id: 'old', period_start: '2026-03-01', period_end: '2026-03-07', hours_total: 10, gross_pay: 180 },
]
const less = [
  { pay_stub_id: 'w1', description: 'Backcharge: Overnight loan · 1 of 2 from $800.00', amount: 648 },
  { pay_stub_id: 'w2', description: 'Backcharge: Overnight loan · 2 of 2 from $800.00', amount: 152 },
  { pay_stub_id: 'w2', description: 'Advance: Payroll advance via Venmo', amount: 200 },
]
const payments = [
  { pay_stub_id: 'w2', amount: 350, paid_at: '2026-07-29T17:00:00Z', memo: 'Cash App #D-4KX2M7QPL "Cashapp"', source_kind: 'cashapp', source_id: '#D-4KX2M7QPL' },
  { pay_stub_id: 'w3', amount: 190, paid_at: '2026-09-15T17:00:00Z', memo: 'Cash App #D-2NV6C8YEA "Advance" · 2 of 2 from $500.00', source_kind: 'cashapp', source_id: '#D-2NV6C8YEA' },
  { pay_stub_id: 'w3', amount: 500, paid_at: '2026-09-08T17:00:00Z', memo: 'mercury', source_kind: null, source_id: null },
  { pay_stub_id: 'old', amount: 180, paid_at: '2026-03-09T17:00:00Z', memo: null },
]
const base = { stubs, payments, less, additional: [{ pay_stub_id: 'w3', description: 'Agreed weekly pay', line_total: 20 }], dayHours: [], hourlyWage: 18, from: '2026-04-01', to: '2026-11-30', countFrom: '2026-04-01', paidDay }

describe('buildPayLedgerPaper', () => {
  const paper = buildPayLedgerPaper(base)

  it('puts every report in the range on the paper, oldest first, whatever was paid on it', () => {
    expect(paper.weeks.map((w) => w.stubId)).toEqual(['w1', 'w2', 'w3'])
  })

  it('keeps a week a Less line closed by itself, with the line under it', () => {
    const w1 = paper.weeks[0]!
    expect(w1.lines).toEqual([
      { kind: 'earned', label: 'Earned, 36 h at $18.00', amount: 648 },
      { kind: 'less', label: 'Less: Backcharge: Overnight loan · 1 of 2 from $800.00', amount: -648 },
    ])
    expect([w1.net, w1.paid, w1.left, w1.state]).toEqual([0, 0, 0, 'closed'])
  })

  it('draws a week as earned, its lines, its payments in date order, and what is left', () => {
    const w2 = paper.weeks[1]!
    expect(w2.lines.map((l) => [l.kind, l.amount])).toEqual([['earned', 720], ['less', -152], ['less', -200], ['paid', -350]])
    expect(w2.lines[3]!.label).toBe('Paid Jul 29 · Cash App #D-4KX2M7QPL')
    expect([w2.net, w2.paid, w2.left, w2.state]).toEqual([368, 350, 18, 'owed'])
    const w3 = paper.weeks[2]!
    expect(w3.lines.map((l) => l.label)).toEqual(['Earned, 45 h at $18.00', 'Additional: Agreed weekly pay', 'Paid Sep 8 · Mercury', 'Paid Sep 15 · Cash App #D-2NV6C8YEA · part of $500.00'])
    expect([w3.net, w3.paid, w3.left]).toEqual([830, 690, 140])
  })

  it('adds up: earned plus additional, less taken out, less paid, is what is owed', () => {
    const t = paper.totals
    expect(t).toEqual({ earned: 2178, additional: 20, takenOut: 1000, paid: 1040, payments: 3, owed: 158 })
    expect(Math.round((t.earned + t.additional - t.takenOut - t.paid) * 100) / 100).toBe(t.owed)
    expect(Math.round(paper.weeks.reduce((a, w) => a + w.left, 0) * 100) / 100).toBe(t.owed)
  })

  it('leaves out a report wholly outside the range, and takes one that straddles its edge', () => {
    expect(buildPayLedgerPaper({ ...base, from: '2026-07-22', to: '2026-08-31' }).weeks.map((w) => w.stubId)).toEqual(['w2', 'w3'])
    expect(buildPayLedgerPaper({ ...base, from: '2026-01-01', countFrom: null }).weeks.map((w) => w.stubId)).toEqual(['old', 'w1', 'w2', 'w3'])
  })

  it('marks a week paid past its net', () => {
    const over = buildPayLedgerPaper({ ...base, payments: [...payments, { pay_stub_id: 'w1', amount: 25, paid_at: '2026-07-06T17:00:00Z', memo: null }] })
    expect([over.weeks[0]!.left, over.weeks[0]!.state]).toEqual([-25, 'over'])
  })

  it('counts hours on no report inside the range and after the start day, apart from the totals', () => {
    const dayHours = [
      { workDate: '2026-02-03', hours: 8 }, // before the day pay is counted from
      { workDate: '2026-07-01', hours: 8 }, // on a report
      { workDate: '2026-11-10', hours: 6 },
      { workDate: '2026-11-12', hours: 4 },
      { workDate: '2026-11-24', hours: 5 },
      { workDate: '2026-12-02', hours: 9 }, // after the range
    ]
    const p = buildPayLedgerPaper({ ...base, dayHours })
    expect(p.unreported).toEqual({ weeks: 2, hours: 15, dollars: 270 })
    expect(p.totals.owed).toBe(158)
    expect(buildPayLedgerPaper({ ...base, dayHours, hourlyWage: null }).unreported.dollars).toBeNull()
  })
})

describe('the words on a line', () => {
  it('says the rate only when the hours times it is the gross', () => {
    expect(earnedLineWords(40.48, 678.04)).toBe('Earned, 40.48 h at $16.75')
    expect(earnedLineWords(4.33, 300)).toBe('Earned, 4.33 h')
    expect(earnedLineWords(0, 300)).toBe('Earned')
    // The gross is worked out from finer hours than the two places a report keeps, so it sits a few cents off.
    expect(earnedLineWords(46.38, 776.95, 16.75)).toBe('Earned, 46.38 h at $16.75')
    expect(earnedLineWords(37.66, 630.78, 16.75)).toBe('Earned, 37.66 h at $16.75')
    // A week at an older wage, or a flat week, says its hours alone.
    expect(earnedLineWords(40, 640, 16.75)).toBe('Earned, 40 h at $16.00')
    expect(earnedLineWords(46.38, 777.5, 16.75)).toBe('Earned, 46.38 h')
    expect(earnedLineWords(4.33, 300, 10)).toBe('Earned, 4.33 h')
  })
  it('says how a payment was sent and never its memo', () => {
    expect(paymentSentWords({ memo: 'Cash App #D-ab12cd "Week"', source_kind: 'cashapp', source_id: '#D-AB12CD' })).toBe('Cash App #D-AB12CD')
    expect(paymentSentWords({ memo: 'Cashapp 500', source_kind: null, source_id: null })).toBe('Cash App')
    expect(paymentSentWords({ memo: 'Cash App #D-ab12cd "Week"', source_kind: null, source_id: null })).toBe('Cash App #D-AB12CD')
    expect(paymentSentWords({ memo: 'Mercury ACH', source_kind: 'mercury', source_id: null })).toBe('Mercury')
    expect(paymentSentWords({ memo: '1190 from client direct paid against 781.91 is 408.09 remaining', source_kind: null, source_id: null })).toBe('')
    expect(paymentSentWords({ memo: null })).toBe('')
  })
  it('writes a day with its year only outside the range’s year', () => {
    expect(ledgerDayWords('2026-07-29', 2026)).toBe('Jul 29')
    expect(ledgerDayWords('2025-12-30', 2026)).toBe('Dec 30, 2025')
  })
})

describe('the range', () => {
  it('opens from the day pay is counted from, or the first report after it, to today', () => {
    expect(defaultLedgerRange({ countFrom: '2026-04-01', firstPeriodStart: '2026-03-22', todayYmd: '2026-12-01' })).toEqual({ from: '2026-04-01', to: '2026-12-01' })
    expect(defaultLedgerRange({ countFrom: '2026-04-01', firstPeriodStart: '2026-06-07', todayYmd: '2026-12-01' })).toEqual({ from: '2026-06-07', to: '2026-12-01' })
    expect(defaultLedgerRange({ countFrom: null, firstPeriodStart: '2026-03-22', todayYmd: '2026-12-01' })).toEqual({ from: '2026-03-22', to: '2026-12-01' })
    expect(defaultLedgerRange({ countFrom: null, firstPeriodStart: null, todayYmd: '2026-12-01' })).toEqual({ from: '2026-01-01', to: '2026-12-01' })
  })
  it('refuses a range that is backwards, before the start day or past today', () => {
    const ok = { from: '2026-04-01', to: '2026-11-30', countFrom: '2026-04-01', todayYmd: '2026-12-01' }
    expect(ledgerRangeCheck(ok)).toBeNull()
    expect(ledgerRangeCheck({ ...ok, from: '2026-12-01' })).toBe('The first day is after the last day.')
    expect(ledgerRangeCheck({ ...ok, from: '2026-03-01' })).toBe('Pay is not counted before that day.')
    expect(ledgerRangeCheck({ ...ok, to: '2026-12-05' })).toBe('The last day cannot be after today.')
    expect(ledgerRangeCheck({ ...ok, from: '2026-03-01', countFrom: null })).toBeNull()
  })
  it('says the hours on no report, or nothing', () => {
    expect(ledgerUnreportedWords({ weeks: 2, hours: 39, dollars: 702 })).toBe('Hours not yet on a pay report: 2 weeks, 39 h, about $702.00. They are not in the totals above.')
    expect(ledgerUnreportedWords({ weeks: 1, hours: 8.2, dollars: null })).toBe('Hours not yet on a pay report: 1 week, 8.2 h. They are not in the totals above.')
    expect(ledgerUnreportedWords({ weeks: 0, hours: 0, dollars: 0 })).toBeNull()
  })
})

describe('charges and credits on no pay report', () => {
  // Made-up rows. `taken` was taken from week w1, so it is that week's Less line and is not counted again here.
  const offsets = [
    { id: 'o1', type: 'damage', amount: 120.1, occurred_date: '2026-07-08', description: 'Cracked a tub on the made-up job' },
    { id: 'o2', type: 'backcharge', amount: 75.2, occurred_date: '2026-07-22', description: null },
    { id: 'o3', type: 'employee_credit', amount: 40, occurred_date: '2026-09-02', description: '  Bought fittings  ' },
    { id: 'o4', type: 'damage', amount: 30, occurred_date: '2026-05-11', description: 'Before the range' },
    { id: 'o5', type: 'backcharge', amount: 999, occurred_date: '2026-10-01', description: 'After the range' },
    { id: 'taken', type: 'backcharge', amount: 800, occurred_date: '2026-06-30', description: 'Overnight loan', pay_stub_id: 'w1' },
    { id: 'zero', type: 'damage', amount: 0, occurred_date: '2026-07-09', description: null },
  ]
  const off = buildLedgerPaperOffReport({ offsets, from: '2026-06-01', to: '2026-09-30', owed: 500 })

  it('puts the open ones inside the two dates in line, oldest first, each named by its kind', () => {
    expect(off.lines.map((l) => [l.id, l.label, l.amount])).toEqual([
      ['o1', 'Damage · Jul 8 · Cracked a tub on the made-up job', -120.1],
      ['o2', 'Back-charge · Jul 22', -75.2],
      ['o3', 'Credit · Sep 2 · Bought fittings', 40],
    ])
    expect(off.lines.map((l) => l.credit)).toEqual([false, false, true])
  })

  it('leaves off one taken from a week, one of nothing and one dated after the last date', () => {
    const ids = off.lines.map((l) => l.id)
    expect(ids).not.toContain('taken')
    expect(ids).not.toContain('zero')
    expect(ids).not.toContain('o5')
  })

  it('carries one dated before the first date in as a sum', () => {
    expect(off.broughtForward).toEqual({ count: 1, amount: -30 })
    expect(off.lines.map((l) => l.id)).not.toContain('o4')
  })

  it('adds up each kind that has any, to the cent, with what was brought forward in it', () => {
    expect(off.kinds).toEqual([
      { kind: 'Damage', credit: false, count: 2, amount: -150.1 },
      { kind: 'Back-charge', credit: false, count: 1, amount: -75.2 },
      { kind: 'Credit', credit: true, count: 1, amount: 40 },
    ])
    expect(off.net).toBe(-185.3)
  })

  it('ends in the balance: what is owed on the weeks with every open charge and credit taken in', () => {
    expect(off.balance).toBe(314.7)
    // The kinds, the lines and the sum brought forward are the same money counted three ways.
    const cents = (n: number) => Math.round(n * 100)
    expect(off.kinds.reduce((a, k) => a + cents(k.amount), 0)).toBe(cents(off.net))
    expect(off.lines.reduce((a, l) => a + cents(l.amount), 0) + cents(off.broughtForward.amount)).toBe(cents(off.net))
  })

  it('goes under zero when the person owes more than the weeks owe them', () => {
    const under = buildLedgerPaperOffReport({ offsets: [{ id: 'x', type: 'damage', amount: 650, occurred_date: '2026-07-01', description: null }], from: '2026-06-01', to: '2026-09-30', owed: 500 })
    expect(under.balance).toBe(-150)
  })

  it('is nothing at all for a person with none, and the balance is what the weeks owe', () => {
    expect(buildLedgerPaperOffReport({ offsets: [], from: '2026-06-01', to: '2026-09-30', owed: 500 })).toEqual({ lines: [], broughtForward: { count: 0, amount: 0 }, kinds: [], net: 0, balance: 500 })
  })

  it('names a kind it was never told about by its own word', () => {
    const odd = buildLedgerPaperOffReport({ offsets: [{ id: 'y', type: 'tool_loss', amount: 10, occurred_date: '2026-07-01', description: null }], from: '2026-06-01', to: '2026-09-30', owed: 0 })
    expect(odd.lines[0]?.label).toBe('Tool loss · Jul 1')
    expect(odd.balance).toBe(-10)
  })

  it('rides on the paper with the balance worked from what its weeks owe, and is null with nothing open', () => {
    const paper = buildPayLedgerPaper({ ...base, from: '2026-06-01', to: '2026-09-30', offsets })
    expect(paper.off?.lines.map((l) => l.id)).toEqual(['o1', 'o2', 'o3'])
    expect(paper.off?.balance).toBe(Math.round((paper.totals.owed - 185.3) * 100) / 100)
    expect(buildPayLedgerPaper(base).off).toBeNull()
    expect(buildPayLedgerPaper({ ...base, offsets: [] }).off).toBeNull()
    expect(buildPayLedgerPaper({ ...base, offsets: offsets.filter((o) => o.id === 'taken') }).off).toBeNull()
  })

  it('words the mark, a kind’s count and the last line', () => {
    expect(ledgerOffMarkWords(false)).toBe('Not yet taken from pay')
    expect(ledgerOffMarkWords(true)).toBe('Not yet paid')
    expect(ledgerOffKindWords({ kind: 'Damage', credit: false, count: 2 })).toBe('Damage, 2 not yet taken from pay')
    expect(ledgerOffKindWords({ kind: 'Credit', credit: true, count: 1 })).toBe('Credit, 1 not yet paid')
    expect([ledgerBalanceWords(12), ledgerBalanceWords(-12), ledgerBalanceWords(0)]).toEqual(['Balance, still owed', 'Balance, owed back', 'Balance, even'])
  })

  it('stands each one where its date falls among the weeks', () => {
    const paper = buildPayLedgerPaper({ ...base, from: '2026-06-01', to: '2026-09-30' })
    const seq = ledgerPaperSequence(paper.weeks, off.lines).map((b) => (b.kind === 'week' ? `week ${b.week.periodStart}` : `line ${b.line.id}`))
    // w1 is Jun 28 to Jul 4, w2 Jul 19 to 25, w3 Aug 30 to Sep 5. Jul 8 is between w1 and w2, Jul 22 is in w2, Sep 2 is in w3.
    expect(seq).toEqual(['week 2026-06-28', 'line o1', 'week 2026-07-19', 'line o2', 'week 2026-08-30', 'line o3'])
    expect(ledgerPaperSequence([], off.lines).map((b) => b.kind)).toEqual(['offset', 'offset', 'offset'])
    expect(ledgerPaperSequence(paper.weeks, []).every((b) => b.kind === 'week')).toBe(true)
  })
})
