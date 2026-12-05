import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import type { BankCheck } from './checkCleared'
import {
  checkAtBankWords,
  checksToHold,
  drawerHoldFor,
  heldByJobForPayoffs,
  heldCheckChip,
  heldCheckCountYmd,
  heldCheckExpectedYmd,
  heldCheckFit,
  heldCheckFitWords,
  heldCheckLine,
  heldCheckOpenBills,
  heldCheckPayoffWords,
  heldCheckStanding,
  heldCheckTotals,
  heldChecksNeedsYou,
  heldChecksView,
  heldLineWaits,
  holdDraftFromFit,
  holdDraftProblem,
  holdFitLabel,
  holdFootWords,
  holdLabel,
  holdLinesPayload,
  payerNamesAgree,
  type HeldCheckFacts,
  type HeldCheckLineRow,
  type HeldCheckOpenBill,
  type HeldCheckRow,
} from './heldCheck'

// Every name, address, job, check number, day and amount here is made up. The check is the mock-up's: deposited
// Tue, Nov 24, posted by the bank Wed, Nov 25, and named for Wed, Dec 2.
const bank = (over: Partial<BankCheck> = {}): BankCheck => ({ id: 'b1', amount: 16455.5, status: 'pending', depositedYmd: '2026-11-24', postedYmd: null, bankDayYmd: '2026-12-02', checkNumber: '1184', failureReason: null, ...over })
const hold = (over: Partial<HeldCheckRow> = {}): HeldCheckRow => ({
  id: 'h1',
  mercury_transaction_id: 'b1',
  check_number: '1184',
  check_amount: 16455.5,
  payer_name: 'Marisol Okafor',
  received_on: null,
  deposited_on: '2026-11-24',
  bank_day: '2026-12-02',
  held_at: '2026-11-24T16:00:00Z',
  unread_at: null,
  counted_on: null,
  ended_at: null,
  end_reason: null,
  end_note: null,
  ...over,
})
const line = (over: Partial<HeldCheckLineRow> = {}): HeldCheckLineRow => ({ id: 'l1', held_check_id: 'h1', job_id: 'j1', invoice_id: 'i1', amount: 4420, counted_at: null, payment_id: null, left_reason: null, ...over })
const bill = (invoiceId: string, jobId: string, open: number, over: Partial<HeldCheckOpenBill> = {}): HeldCheckOpenBill => ({ invoiceId, jobId, jobNumber: jobId.toUpperCase(), jobName: 'Okafor house', payerKey: 'c1', payerName: 'Marisol Okafor', place: '212 Larkspur Court, Austin', sentYmd: '2026-11-02', open, liened: false, ...over })

// Four bills at one place come to the check. A fifth, at the same place, is the trip charge the check is not for.
const BILLS: HeldCheckOpenBill[] = [
  bill('i1', 'j2041', 4420, { liened: true, sentYmd: '2026-11-02' }),
  bill('i2', 'j2041', 3000, { liened: true, sentYmd: '2026-11-10' }),
  bill('i3', 'j2058', 5160.5, { liened: true, sentYmd: '2026-11-09' }),
  bill('i4', 'j2063', 3875, { liened: true, sentYmd: '2026-08-18' }),
  bill('i5', 'j2071', 640, { place: '9 Other Road', sentYmd: '2026-09-03' }),
]

describe('the day a held check counts', () => {
  it('expects the bank’s named day, else seven days from the deposit', () => {
    expect(heldCheckExpectedYmd({ depositedYmd: '2026-11-24', bankDayYmd: '2026-12-02' })).toBe('2026-12-02')
    expect(heldCheckExpectedYmd({ depositedYmd: '2026-11-24', bankDayYmd: null })).toBe('2026-12-01')
    expect(heldCheckExpectedYmd({ depositedYmd: null, bankDayYmd: null })).toBeNull()
  })

  it('counts on that day once the bank has posted, and on the posting when the bank posts late', () => {
    expect(heldCheckCountYmd({ depositedYmd: '2026-11-24', postedYmd: null, bankDayYmd: '2026-12-02' })).toBeNull()
    expect(heldCheckCountYmd({ depositedYmd: '2026-11-24', postedYmd: '2026-11-25', bankDayYmd: '2026-12-02' })).toBe('2026-12-02')
    expect(heldCheckCountYmd({ depositedYmd: '2026-11-24', postedYmd: '2026-12-04', bankDayYmd: '2026-12-02' })).toBe('2026-12-04')
    expect(heldCheckCountYmd({ depositedYmd: '2026-11-24', postedYmd: '2026-11-25', bankDayYmd: null })).toBe('2026-12-01')
  })
})

describe('heldCheckStanding', () => {
  it('reads at the bank before the bank posts the check and after', () => {
    expect(heldCheckStanding(hold(), [line()], bank(), '2026-11-24')).toMatchObject({ state: 'at_bank', live: true, countYmd: '2026-12-02', postedYmd: null })
    expect(heldCheckStanding(hold(), [line()], bank({ status: 'sent', postedYmd: '2026-11-25' }), '2026-12-01')).toMatchObject({ state: 'at_bank', countYmd: '2026-12-02', postedYmd: '2026-11-25' })
  })

  it('is due on the bank’s day once posted, and late when the day comes with no posting', () => {
    expect(heldCheckStanding(hold(), [line()], bank({ status: 'sent', postedYmd: '2026-11-25' }), '2026-12-02').state).toBe('due')
    expect(heldCheckStanding(hold(), [line()], bank(), '2026-12-02').state).toBe('at_bank')
    expect(heldCheckStanding(hold(), [line()], bank(), '2026-12-03')).toMatchObject({ state: 'late', countYmd: '2026-12-02' })
  })

  it('stands on the hold’s own copy of the bank’s days when the bank’s row was not read', () => {
    expect(heldCheckStanding(hold(), [line()], null, '2026-12-05')).toMatchObject({ state: 'at_bank', countYmd: '2026-12-02', postedYmd: null })
  })

  it('tells a check the bank could not read from one the paying bank sent back', () => {
    expect(heldCheckStanding(hold(), [line()], bank({ status: 'failed' }), '2026-11-25').state).toBe('unread')
    expect(heldCheckStanding(hold(), [line()], bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' }), '2026-11-30')).toMatchObject({ state: 'came_back', live: true, bankReason: 'Insufficient funds' })
  })

  it('reads a check in the drawer, and asks for its deposit after three days', () => {
    const drawer = hold({ mercury_transaction_id: null, deposited_on: null, bank_day: null, received_on: '2026-11-24' })
    expect(heldCheckStanding(drawer, [line()], null, '2026-11-26')).toMatchObject({ state: 'in_drawer', askDeposit: false, countYmd: null })
    expect(heldCheckStanding(drawer, [line()], null, '2026-11-27')).toMatchObject({ state: 'in_drawer', askDeposit: true })
    expect(heldCheckStanding({ ...drawer, unread_at: '2026-11-25T15:00:00Z' }, [line()], null, '2026-11-25')).toMatchObject({ state: 'unread', live: true })
  })

  it('reads each end, and a count that left a line', () => {
    expect(heldCheckStanding(hold({ ended_at: '2026-12-02T12:20:00Z', end_reason: 'counted', counted_on: '2026-12-02' }), [line({ counted_at: '2026-12-02T12:20:00Z' })], null, '2026-12-02')).toMatchObject({ state: 'counted', live: false, countYmd: '2026-12-02' })
    expect(heldCheckStanding(hold({ ended_at: '2026-11-30T12:00:00Z', end_reason: 'came_back', end_note: 'Insufficient funds' }), [line()], null, '2026-11-30')).toMatchObject({ state: 'came_back', live: false, bankReason: 'Insufficient funds' })
    expect(heldCheckStanding(hold({ ended_at: '2026-11-26T12:00:00Z', end_reason: 'let_go' }), [line()], null, '2026-11-30').state).toBe('let_go')
    const part = heldCheckStanding(hold({ counted_on: '2026-12-02' }), [line({ counted_at: '2026-12-02T12:20:00Z' }), line({ id: 'l2', left_reason: 'The bill is no longer open' })], null, '2026-12-02')
    expect(part).toMatchObject({ state: 'counted_in_part', live: true })
    expect(heldLineWaits(part, line({ counted_at: '2026-12-02T12:20:00Z' }))).toBe(false)
    expect(heldLineWaits(part, line({ id: 'l2' }))).toBe(true)
  })
})

describe('heldCheckFit', () => {
  it('finds the bills at one place that come to the check to the cent, liened ones first', () => {
    const answer = heldCheckFit({ amount: 16455.5, payerName: 'DEPOSIT' }, BILLS)
    expect(answer.ways).toBe(1)
    expect(answer.fit).toMatchObject({ kind: 'place', liens: 3, place: '212 Larkspur Court, Austin' })
    expect(answer.fit!.bills.map((b) => b.invoiceId)).toEqual(['i4', 'i1', 'i3', 'i2'])
    expect(plainSentence(heldCheckFitWords(answer))).toBe('It fits 4 bills at 212 Larkspur Court, Austin to the cent. Those bills sit behind 3 filed liens.')
    expect(holdFitLabel(4)).toBe('Hold it for these 4 bills')
  })

  it('finds one bill, one job’s bills and every bill of a payer', () => {
    const one = heldCheckFit({ amount: 640 }, BILLS)
    expect(one.fit).toMatchObject({ kind: 'bill', liens: 0 })
    expect(plainSentence(heldCheckFitWords(one))).toBe('It fits 1 bill on J2071 Okafor house to the cent.')
    expect(holdFitLabel(1)).toBe('Hold it for this bill')
    const job = heldCheckFit({ amount: 7420 }, BILLS)
    expect(job.fit).toMatchObject({ kind: 'job', liens: 1 })
    expect(plainSentence(heldCheckFitWords(job))).toBe('It fits 2 bills on J2041 Okafor house to the cent. Those bills sit behind 1 filed lien.')
    const all = heldCheckFit({ amount: 17095.5 }, BILLS)
    expect(all.fit).toMatchObject({ kind: 'payer' })
    expect(plainSentence(heldCheckFitWords(all))).toBe('It fits the 5 open bills of Marisol Okafor to the cent. Those bills sit behind 3 filed liens.')
  })

  it('offers nothing when the check fits no set, or a cent off', () => {
    expect(heldCheckFit({ amount: 16455.49 }, BILLS)).toEqual({ fit: null, ways: 0 })
    expect(plainSentence(heldCheckFitWords({ fit: null, ways: 0 }))).toBe('It fits no open bill to the cent. Say which bills it is for.')
    expect(heldCheckFit({ amount: 0 }, BILLS)).toEqual({ fit: null, ways: 0 })
  })

  it('lets the bank’s name break a tie, and offers nothing when it cannot', () => {
    const two = [bill('a1', 'ja', 900, { payerKey: 'c1', payerName: 'Marisol Okafor' }), bill('b1', 'jb', 900, { payerKey: 'c2', payerName: 'Tavish Brandt Homes LLC' })]
    expect(heldCheckFit({ amount: 900, payerName: 'DEPOSIT' }, two)).toEqual({ fit: null, ways: 2 })
    expect(plainSentence(heldCheckFitWords({ fit: null, ways: 2 }))).toBe('It fits open bills more than one way. Say which bills it is for.')
    expect(heldCheckFit({ amount: 900, payerName: 'TAVISH BRANDT HOMES' }, two).fit?.bills[0]?.invoiceId).toBe('b1')
  })

  it('counts a job’s one bill as one way, not as a bill and a job', () => {
    expect(heldCheckFit({ amount: 5160.5 }, BILLS)).toMatchObject({ ways: 1, fit: { kind: 'bill' } })
  })
})

describe('payerNamesAgree', () => {
  it('reads past case, punctuation and LLC, and never agrees on a scrap', () => {
    expect(payerNamesAgree('TAVISH BRANDT HOMES', 'Tavish Brandt Homes, LLC')).toBe(true)
    expect(payerNamesAgree('Brandt Homes', 'Tavish Brandt Homes LLC')).toBe(true)
    expect(payerNamesAgree('Okafor', 'Brandt')).toBe(false)
    expect(payerNamesAgree('', 'Marisol Okafor')).toBe(false)
    expect(payerNamesAgree('Mar', 'Marisol Okafor')).toBe(false)
  })
})

describe('the hold’s lines and totals', () => {
  it('draws a fit as lines, and totals the check, held and left', () => {
    const lines = holdDraftFromFit(heldCheckFit({ amount: 16455.5 }, BILLS).fit)
    expect(lines).toHaveLength(4)
    expect(heldCheckTotals(16455.5, lines)).toEqual({ check: 16455.5, held: 16455.5, left: 0 })
    expect(heldCheckTotals('1000.10', [{ amount: 400.05 }, { amount: '200' }])).toEqual({ check: 1000.1, held: 600.05, left: 400.05 })
    expect(holdDraftProblem(16455.5, lines, BILLS)).toBeNull()
    expect(holdLabel(4)).toBe('Hold this check for 4 bills')
    expect(holdLabel(1)).toBe('Hold this check for 1 bill')
    expect(holdLabel(0)).toBe('Hold this check')
  })

  it('says why a hold cannot be made, in the database’s words', () => {
    expect(holdDraftProblem(900, [], BILLS)).toBe('Say which bills the check is for')
    expect(holdDraftProblem(900, [{ invoiceId: 'i5', amount: 0 }], BILLS)).toBe('Say which bills the check is for')
    expect(holdDraftProblem(900, [{ invoiceId: 'i5', amount: 640.01 }], BILLS)).toBe('A line is more than its bill has open')
    expect(holdDraftProblem(900, [{ invoiceId: 'i5', amount: 640 }, { invoiceId: 'i2', amount: 300 }], BILLS)).toBe('The lines come to more than the check')
    expect(holdDraftProblem(900, [{ invoiceId: 'i5', amount: 640 }, { invoiceId: 'i2', amount: 260 }], BILLS)).toBeNull()
  })

  it('sends only the lines with something placed', () => {
    expect(holdLinesPayload([{ invoiceId: 'i5', amount: 640 }, { invoiceId: 'i2', amount: 0 }])).toEqual([{ invoice_id: 'i5', amount: 640 }])
  })

  it('says when the check counts, and promises nothing a later piece builds', () => {
    expect(plainSentence(holdFootWords(bank()))).toBe('Nothing counts until the check clears. That is Dec 2, once the bank has posted it. The bills stay open.')
    expect(plainSentence(holdFootWords(null))).toContain('A check in the drawer starts no clock.')
  })
})

describe('which checks the Dashboard offers', () => {
  const checks = [bank(), bank({ id: 'b2', depositedYmd: '2026-11-20', status: 'sent', postedYmd: '2026-11-21', bankDayYmd: '2026-11-23' }), bank({ id: 'b3', status: 'failed' }), bank({ id: 'b4', depositedYmd: '2026-11-23' }), bank({ id: 'b5', depositedYmd: '2026-11-22' })]

  it('offers a check not failed, not past its day, not held and not applied', () => {
    const offered = checksToHold(checks, [{ mercury_transaction_id: 'b4', ended_at: null }, { mercury_transaction_id: 'b1', ended_at: '2026-11-24T18:00:00Z' }], new Set(['b5']), '2026-11-24')
    expect(offered.map((c) => c.id)).toEqual(['b1'])
  })

  it('says what a check is and the day the bank makes it good', () => {
    expect(plainSentence(checkAtBankWords(bank(), 'Marisol Okafor', '2026-11-24'))).toBe('$16,455.50, check 1184, from Marisol Okafor. The bank says it clears Dec 2.')
    expect(plainSentence(checkAtBankWords(bank({ bankDayYmd: null, checkNumber: '' }), null, '2026-11-24'))).toBe('$16,455.50. Its seven days end Dec 1.')
    expect(plainSentence(checkAtBankWords(bank(), null, '2026-12-03'))).toBe('$16,455.50, check 1184. The bank named Dec 2 and has not posted it.')
  })

  it('pairs a new deposit with the one drawer hold of its amount, and its number when both have one', () => {
    const drawer = hold({ id: 'h2', mercury_transaction_id: null })
    expect(drawerHoldFor(bank(), [drawer, hold()])?.id).toBe('h2')
    expect(drawerHoldFor(bank({ checkNumber: '01184' }), [drawer])?.id).toBe('h2')
    expect(drawerHoldFor(bank({ checkNumber: '2200' }), [drawer])).toBeNull()
    expect(drawerHoldFor(bank({ amount: 16455.49 }), [drawer])).toBeNull()
    expect(drawerHoldFor(bank(), [drawer, { ...drawer, id: 'h3' }])).toBeNull()
    expect(drawerHoldFor(bank(), [{ ...drawer, ended_at: '2026-11-25T00:00:00Z' }])).toBeNull()
  })
})

describe('what each screen says of a hold', () => {
  const at = (h: HeldCheckRow, lines: HeldCheckLineRow[], b: BankCheck | null, today: string) => heldCheckStanding(h, lines, b, today)
  const said = (h: HeldCheckRow, lines: HeldCheckLineRow[], b: BankCheck | null, today: string, liens = 0) => {
    const l = heldCheckLine({ hold: h, lines, standing: at(h, lines, b, today), liens, todayYmd: today })
    return l && { ...l, head: plainSentence(l.head), say: plainSentence(l.say), foot: l.foot && plainSentence(l.foot) }
  }
  const four = [line(), line({ id: 'l2', invoice_id: 'i2' }), line({ id: 'l3', invoice_id: 'i3', job_id: 'j2' }), line({ id: 'l4', invoice_id: 'i4', job_id: 'j3' })]

  it('wears one chip while it waits, the same before and after the bank posts', () => {
    expect(heldCheckChip(hold(), at(hold(), four, bank(), '2026-11-24'))).toBe('check 1184 at the bank · clears Dec 2')
    expect(heldCheckChip(hold(), at(hold(), four, bank({ status: 'sent', postedYmd: '2026-11-25' }), '2026-11-30'))).toBe('check 1184 at the bank · clears Dec 2')
    expect(heldCheckChip(hold(), at(hold(), four, bank(), '2026-12-03'))).toBe('check 1184 late at the bank')
    expect(heldCheckChip(hold({ check_number: null, mercury_transaction_id: null }), at(hold({ mercury_transaction_id: null }), four, null, '2026-11-24'))).toBe('the check in the drawer')
    expect(heldCheckChip(hold(), at(hold({ ended_at: '2026-11-26T00:00:00Z', end_reason: 'let_go' }), four, null, '2026-11-27'))).toBe('')
  })

  it('holds Payoffs on the bank while the check waits, and says nothing once it has ended', () => {
    expect(plainSentence(heldCheckPayoffWords(hold(), at(hold(), four, bank(), '2026-11-24'))!)).toBe('Check 1184 is at the bank. It clears Dec 2. The release waits for it.')
    expect(plainSentence(heldCheckPayoffWords(hold(), at(hold(), four, bank(), '2026-12-03'))!)).toBe('Check 1184 is late at the bank. The release waits for it.')
    expect(plainSentence(heldCheckPayoffWords(hold(), at(hold(), four, bank({ status: 'failed' }), '2026-11-25'))!)).toBe('Check 1184 is back in the drawer. The release waits for it.')
    expect(heldCheckPayoffWords(hold(), at(hold({ ended_at: '2026-12-02T00:00:00Z', end_reason: 'counted', counted_on: '2026-12-02' }), four, null, '2026-12-02'))).toBeNull()
  })

  it('says nothing on the Dashboard of a check quietly at the bank', () => {
    expect(said(hold(), four, bank(), '2026-11-24')).toBeNull()
    expect(said(hold(), four, bank({ status: 'sent', postedYmd: '2026-11-25' }), '2026-12-02')).toBeNull()
  })

  it('says a check cleared, for three days, with the liens to release', () => {
    const counted = hold({ ended_at: '2026-12-02T12:20:00Z', end_reason: 'counted', counted_on: '2026-12-02' })
    const done = four.map((l) => ({ ...l, counted_at: '2026-12-02T12:20:00Z' }))
    expect(said(counted, done, bank({ status: 'sent', postedYmd: '2026-11-25' }), '2026-12-02', 3)).toEqual({
      tone: 'green',
      head: 'Check 1184 cleared.',
      say: 'The bank posted it Nov 25. It is counted on 4 bills, $16,455.50, dated Dec 2. 3 liens are paid and still on record.',
      foot: 'Nobody pressed anything. The bills were chosen when the check was held.',
      press: 'release',
    })
    expect(said(counted, done, null, '2026-12-05')).toMatchObject({ press: null, say: 'It is counted on 4 bills, $16,455.50, dated Dec 2.' })
    expect(said(counted, done, null, '2026-12-06')).toBeNull()
  })

  it('says a check is late, could not be read, or came back', () => {
    expect(said(hold(), four, bank(), '2026-12-03')).toMatchObject({ tone: 'amber', head: 'Check 1184 is late at the bank.', say: 'The bank named Dec 2. That day has come and the bank has not posted the check. Nothing is counted.', press: 'open' })
    const drawer = hold({ mercury_transaction_id: null, unread_at: '2026-11-25T15:00:00Z' })
    expect(said(drawer, four, null, '2026-11-25')).toMatchObject({ tone: 'amber', head: 'The bank could not read check 1184.', foot: 'The hold stands for its 4 bills. Pair it with the new deposit of $16,455.50 when the bank shows it.', press: 'let_go' })
    const back = hold({ ended_at: '2026-11-30T15:00:00Z', end_reason: 'came_back', end_note: 'Insufficient funds.' })
    expect(said(back, four, bank({ status: 'failed', postedYmd: '2026-11-25' }), '2026-11-30', 3)).toEqual({
      tone: 'red',
      head: 'Check 1184 came back: insufficient funds.',
      say: 'The bank posted it Nov 25 and took it back. It was never counted, so nothing has to be undone. 4 bills are open again.',
      foot: '3 liens stay on record.',
      press: 'case',
    })
    expect(said(back, four, null, '2026-12-04')).toBeNull()
  })

  it('asks for a drawer check’s deposit after three days, and says what a count left', () => {
    const drawer = hold({ mercury_transaction_id: null, received_on: '2026-11-24' })
    expect(said(drawer, [line()], null, '2026-11-25')).toBeNull()
    expect(said(drawer, [line()], null, '2026-11-27')).toMatchObject({ head: 'Check 1184 is in the drawer.', say: 'It is held for 1 bill. Deposit it, and it counts once the bank has made it good.' })
    const part = [line({ counted_at: '2026-12-02T12:20:00Z' }), line({ id: 'l2', left_reason: 'The bill is no longer open' })]
    expect(said(hold({ counted_on: '2026-12-02' }), part, null, '2026-12-02')).toMatchObject({ tone: 'amber', head: 'Check 1184 cleared, and 1 bill was left.', say: 'The bill is no longer open.', press: 'open' })
  })
})

describe('heldCheckOpenBills', () => {
  const rows = {
    jobs: [
      { id: 'j1', hcp_number: null, click_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin', customer_id: 'c1', customer_name: 'M. Okafor', revenue: 7420 },
      { id: 'j2', hcp_number: null, click_number: '2071', job_name: 'Walk-in repair', job_address: null, customer_id: null, customer_name: 'Tavish Brandt', revenue: 640 },
    ],
    invoices: [
      { id: 'i1', job_id: 'j1', status: 'billed', amount: 4420, billed_at: '2026-11-02T15:00:00Z' },
      { id: 'i2', job_id: 'j1', status: 'billed', amount: 3000, billed_at: '2026-11-10T15:00:00Z' },
      { id: 'i3', job_id: 'j1', status: 'draft', amount: 900, billed_at: null },
      { id: 'i5', job_id: 'j2', status: 'billed', amount: 640, billed_at: '2026-09-03T15:00:00Z' },
    ],
    payments: [{ job_id: 'j1', invoice_id: 'i1', amount: 1000 }],
    customerNames: { c1: 'Marisol Okafor' },
    lienedJobIds: ['j1'],
  }

  it('lists each sent bill that still owes, net of what it was paid, with its payer, place and lien', () => {
    const { bills, jobLabel } = heldCheckOpenBills(rows)
    expect(bills.map((b) => [b.invoiceId, b.open, b.payerName, b.liened])).toEqual([
      ['i1', 3420, 'Marisol Okafor', true],
      ['i2', 3000, 'Marisol Okafor', true],
      ['i5', 640, 'Tavish Brandt', false],
    ])
    expect(bills[0]).toMatchObject({ jobNumber: '2041', payerKey: 'c1', place: '212 Larkspur Court, Austin', sentYmd: '2026-11-02' })
    expect(bills[2]).toMatchObject({ payerKey: 'tavish brandt', place: null })
    expect(jobLabel).toEqual({ j1: '2041 Okafor main house', j2: '2071 Walk-in repair' })
  })

  it('takes off what live holds already keep for a bill, and drops a bill with nothing left', () => {
    const { bills } = heldCheckOpenBills({ ...rows, heldByInvoice: { i1: 420, i2: 3000 } })
    expect(bills.map((b) => [b.invoiceId, b.open])).toEqual([
      ['i1', 3000],
      ['i5', 640],
    ])
  })
})

describe('heldByJobForPayoffs', () => {
  it('sums a live check’s uncounted lines by job, with where the check is', () => {
    const lines = [line({ job_id: 'j1', amount: 4420 }), line({ id: 'l2', job_id: 'j1', amount: 3000 }), line({ id: 'l3', job_id: 'j2', amount: 5160.5 })]
    const by = heldByJobForPayoffs([hold()], lines, [bank()], '2026-11-24')
    expect(Object.keys(by).sort()).toEqual(['j1', 'j2'])
    expect(by.j1!.amount).toBe(7420)
    expect(plainSentence(by.j1!.say)).toBe('Check 1184 is at the bank. It clears Dec 2. The release waits for it.')
  })

  it('says nothing of a line the count left: the check has cleared, and that bill is open with no check', () => {
    const lines = [line({ job_id: 'j1', counted_at: '2026-12-02T12:00:00Z' }), line({ id: 'l2', job_id: 'j2', left_reason: 'The bill is no longer open' })]
    expect(heldByJobForPayoffs([hold({ counted_on: '2026-12-02' })], lines, [bank({ status: 'sent', postedYmd: '2026-11-25' })], '2026-12-02')).toEqual({})
  })

  it('says nothing of a hold that has ended', () => {
    expect(heldByJobForPayoffs([hold({ ended_at: '2026-11-26T00:00:00Z', end_reason: 'let_go' })], [line()], [bank()], '2026-11-27')).toEqual({})
  })
})

describe('what Needs you says of held checks', () => {
  const TODAY = '2026-11-24'
  const facts = (over: Partial<HeldCheckFacts> = {}): HeldCheckFacts => ({ holds: [], lines: [], bank: [bank()], bankPayer: { b1: 'DEPOSIT' }, toHold: [bank()], bills: BILLS, jobLabel: {}, lienedJobIds: ['j2041', 'j2058', 'j2063'], todayYmd: TODAY, ...over })
  const lineOf = (f: HeldCheckFacts) => heldChecksNeedsYou(heldChecksView(f), f.todayYmd)

  it('says nothing with no check to hold and no hold with news', () => {
    expect(lineOf(facts({ bank: [], toHold: [] }))).toBeNull()
    // A hold that waits at the bank has nothing to say yet.
    expect(lineOf(facts({ toHold: [], holds: [hold()], lines: [line()] }))).toBeNull()
  })

  it('says one check that fits in its own words, with the hold as its press and its two other doors as links', () => {
    const l = lineOf(facts())!
    expect(l).toMatchObject({ count: 1, tone: 'amber', figure: '', checkId: 'b1', holdId: null })
    expect(l.title).toBe('A check is at the bank.')
    expect(l.detail.startsWith('$16,455.50, check 1184, from Marisol Okafor. The bank says it clears Dec 2.')).toBe(true)
    expect(plainSentence(l.shown)).toBe(l.detail)
    expect(l.press).toEqual({ act: 'hold', label: holdFitLabel(4) })
    expect(l.links.map((x) => x.act)).toEqual(['see', 'else'])
  })

  it('asks for the bills when nothing fits, and for the pairing when the drawer holds the check', () => {
    const none = lineOf(facts({ bills: [] }))!
    expect(none.press.act).toBe('choose')
    expect(none.links).toEqual([])
    const drawer = hold({ id: 'h2', mercury_transaction_id: null })
    const paired = lineOf(facts({ holds: [drawer], lines: [line({ held_check_id: 'h2' })] }))!
    expect(paired.press.act).toBe('pair')
    expect(paired.checkId).toBe('b1')
    expect(paired.detail).toContain('held in the drawer for its bills')
  })

  it('says one hold the bank answered with that hold’s own press', () => {
    const back = lineOf(facts({ toHold: [], bank: [bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })], holds: [hold()], lines: [line()], todayYmd: '2026-11-30' }))!
    expect(back).toMatchObject({ count: 1, tone: 'red', holdId: 'h1', checkId: null, figure: '' })
    expect(back.press.act).toBe('case')
    expect(back.title).toContain('came back')
  })

  it('leaves out a check that cleared with no lien to release, which needs nobody', () => {
    const cleared = facts({ toHold: [], lienedJobIds: [], holds: [hold({ ended_at: '2026-12-02T12:20:00Z', end_reason: 'counted', counted_on: '2026-12-02' })], lines: [line({ counted_at: '2026-12-02T12:20:00Z' })], todayYmd: '2026-12-02' })
    const view = heldChecksView(cleared)
    expect(view.said.map((s) => s.line.press)).toEqual([null])
    expect(heldChecksNeedsYou(view, cleared.todayYmd)).toBeNull()
  })

  it('counts several checks on one line that opens the card, red when one came back', () => {
    const two = lineOf(facts({ bank: [bank(), bank({ id: 'b2', amount: 640, checkNumber: '2200' })], toHold: [bank(), bank({ id: 'b2', amount: 640, checkNumber: '2200' })], bankPayer: {} }))!
    expect(two).toMatchObject({ count: 2, tone: 'amber', figure: '2', title: '2 checks to look at', checkId: null, holdId: null })
    expect(two.detail).toBe('2 at the bank with no hold.')
    expect(two.press).toEqual({ act: 'all', label: 'See the checks ›' })
    const mixed = lineOf(facts({ bank: [bank({ id: 'b9', amount: 640, checkNumber: '2200' }), bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })], toHold: [bank({ id: 'b9', amount: 640, checkNumber: '2200' })], bankPayer: {}, holds: [hold()], lines: [line()], todayYmd: '2026-11-30' }))!
    expect(mixed).toMatchObject({ count: 2, tone: 'red' })
    expect(mixed.detail).toBe('1 at the bank with no hold. 1 the bank has answered.')
  })
})
