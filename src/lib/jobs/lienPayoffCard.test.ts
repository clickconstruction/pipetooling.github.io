import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { plainWordsFailures } from '../plainWords'
import type { BankCheck } from './checkCleared'
import { lienPayoffPlaces, type LienPayoffFacts, type LienPayoffRow } from './lienPayoff'
import { FUNDS_CONFIRM_ROLES, PAYOFF_CARD_WORDS, canConfirmFunds, fundsWrites, lienPayoffCard, releaseDue, releaseDueWords, releaseWaitNearDue } from './lienPayoffCard'

// Every name, address, job, instrument, check and amount here is made up.
const TODAY = '2026-11-24'
const FUNDS = { by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'the funds are good' }
/** The bank's deposit of check 1184 for the two liens, deposited Nov 24, the bank's day Dec 2. */
const AT_BANK: BankCheck = { id: 'b1', amount: 12580.5, status: 'pending', depositedYmd: '2026-11-24', postedYmd: null, bankDayYmd: '2026-12-02', checkNumber: '1184', failureReason: null }
const CLEARED: BankCheck = { ...AT_BANK, status: 'sent', depositedYmd: '2026-11-14', postedYmd: '2026-11-15', bankDayYmd: '2026-11-21' }
const CAME_BACK: BankCheck = { ...AT_BANK, status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' }
const paid = (amount: number) => ({ amount, paid_on: '2026-11-24', payment_type: 'Check', reference_number: '1184' })
const jobs = [
  { id: 'j1', hcp_number: null, click_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin, TX', customer_id: 'c1', customer_name: 'Marisol Okafor' },
  { id: 'j2', hcp_number: null, click_number: '2058', job_name: 'Okafor service visit', job_address: '212 Larkspur Ct Austin TX', customer_id: 'c1', customer_name: 'Marisol Okafor' },
]
const facts = (over: Partial<LienPayoffFacts> = {}): LienPayoffFacts => ({
  affidavits: [
    { id: 'a1', job_id: 'j1', amount: 7420, county: 'Travis', recording_number: '2026-0412207', filed_at: '2026-11-09', fields: {} },
    { id: 'a2', job_id: 'j2', amount: 5160.5, county: 'Travis', recording_number: '2026-0412208', filed_at: '2026-11-09', fields: {} },
  ],
  releases: [],
  jobs,
  openByJob: { j1: 7420, j2: 5160.5 },
  paymentsByJob: {},
  bank: [],
  todayYmd: TODAY,
  ...over,
})
const rows = (over: Partial<LienPayoffFacts> = {}): LienPayoffRow[] => lienPayoffPlaces(facts(over))[0]!.rows
const card = (over: Partial<LienPayoffFacts> = {}, today = TODAY) => lienPayoffCard(rows({ ...over, todayYmd: today }), today)
const states = (c: ReturnType<typeof lienPayoffCard>) => c.stops.map((s) => s.state)
const says = (c: ReturnType<typeof lienPayoffCard>) => c.stops.map((s) => plainSentence(s.say))
const bothPaid = { openByJob: { j1: 0, j2: 0 }, paymentsByJob: { j1: [paid(7420)], j2: [paid(5160.5)] } }

describe('the seven-day wait against the ten days (punch list #477, call 5)', () => {
  it('says so when the wait ends within three days of the due day, on it, or after it', () => {
    expect(releaseWaitNearDue('2026-12-02', '2026-12-06')).toBeNull()
    expect(plainSentence(releaseWaitNearDue('2026-12-02', '2026-12-05') ?? '')).toBe('The check’s wait ends Dec 2. That leaves 3 days before the release is due. Ask the bank or counsel.')
    expect(plainSentence(releaseWaitNearDue('2026-12-02', '2026-12-03') ?? '')).toBe('The check’s wait ends Dec 2. That leaves 1 day before the release is due. Ask the bank or counsel.')
    expect(plainSentence(releaseWaitNearDue('2026-12-02', '2026-12-02') ?? '')).toBe('The check’s wait ends Dec 2. That is the day the release is due. Ask the bank or counsel.')
    expect(plainSentence(releaseWaitNearDue('2026-12-02', '2026-11-30') ?? '')).toBe('The check’s wait ends Dec 2. That is 2 days after the release is due. Ask the bank or counsel.')
    expect(releaseWaitNearDue(null, '2026-12-02')).toBeNull()
    expect(releaseWaitNearDue('2026-12-02', null)).toBeNull()
    for (const due of ['2026-12-05', '2026-12-02', '2026-11-30']) expect(plainWordsFailures(plainSentence(releaseWaitNearDue('2026-12-02', due) ?? ''))).toEqual([])
  })

  it('adds the sentence to the card’s line while a check is what the releases wait for, and turns it amber', () => {
    // Asked Nov 24, due Dec 4. The check's wait ends Dec 2: two days of room.
    const asked = { affidavits: facts().affidavits.map((a) => ({ ...a, fields: { releaseAskedYmd: '2026-11-24' } })) }
    const c = card({ ...bothPaid, ...asked, bank: [AT_BANK] }, '2026-11-26')
    expect(plainSentence(c.line)).toBe('Nothing to do today. The releases wait for the check to clear, about Dec 2. The releases are due Dec 4. That leaves 8 days. The check’s wait ends Dec 2. That leaves 2 days before the release is due. Ask the bank or counsel.')
    expect(c.tone).toBe('amber')
    // Asked later, so the due day leaves more than three days: nothing is added.
    const roomy = { affidavits: facts().affidavits.map((a) => ({ ...a, fields: { releaseAskedYmd: '2026-11-27' } })) }
    const r = card({ ...bothPaid, ...roomy, bank: [AT_BANK] }, '2026-11-27')
    expect(plainSentence(r.line)).not.toContain('Ask the bank or counsel.')
    expect(r.tone).toBe('plain')
    // No written request: no due day, and nothing to weigh the wait against.
    expect(plainSentence(card({ ...bothPaid, bank: [AT_BANK] }).line)).not.toContain('Ask the bank or counsel.')
  })
})

describe('lienPayoffCard, the five stops', () => {
  it('asks for the money first, with the sum still open, and every later stop waits', () => {
    const c = card()
    expect(states(c)).toEqual(['now', 'later', 'later', 'later', 'later'])
    expect(says(c)).toEqual(['$12,580.50 is still open on the liens’ bills.', 'After the money is recorded.', 'After the money is recorded.', 'After the notary.', 'After recording.'])
    expect(plainSentence(c.line)).toBe('$12,580.50 is still open here. Record it on each bill, or type one check.')
    expect(c.tone).toBe('plain')
    expect(c.offerFunds).toBe(false)
    expect(c.due).toBeNull()
  })

  it('counts a job’s open money once when two liens sit on the one job (finding 1004)', () => {
    // Two liens on j1, one bill of 100: the job owes 100 in all, not 100 for each lien.
    const twoOnOne = {
      affidavits: [
        { id: 'a1', job_id: 'j1', amount: 100, county: 'Travis', recording_number: '2026-0412207', filed_at: '2026-11-09', fields: {} },
        { id: 'a2', job_id: 'j1', amount: 100, county: 'Travis', recording_number: '2026-0412208', filed_at: '2026-11-10', fields: {} },
      ],
      openByJob: { j1: 100 },
    }
    const c = card(twoOnOne)
    expect(plainSentence(c.stops[0]!.say)).toBe('$100.00 is still open on the liens’ bills.')
    expect(plainSentence(c.line)).toBe('$100.00 is still open here. Record it on each bill, or type one check.')
    // A third lien on another job adds that job's money once.
    const mixed = card({ affidavits: [...twoOnOne.affidavits, { id: 'a3', job_id: 'j2', amount: 5160.5, county: 'Travis', recording_number: '2026-0412209', filed_at: '2026-11-11', fields: {} }], openByJob: { j1: 100, j2: 5160.5 } })
    expect(plainSentence(mixed.stops[0]!.say)).toBe('$5,260.50 is still open on the liens’ bills.')
  })

  it('counts the liens still owing when one is paid', () => {
    const c = card({ openByJob: { j1: 0, j2: 5160.5 }, paymentsByJob: { j1: [paid(7420)] }, bank: [CLEARED] })
    expect(c.stops[0]!.state).toBe('now')
    expect(plainSentence(c.stops[0]!.say)).toBe('$5,160.50 is still open on 1 of 2 liens’ bills.')
  })

  it('asks for a payment row, and names no sum, where nothing is open and no payment is recorded (punch list #477, finding 810)', () => {
    const none = card({ openByJob: { j1: 0, j2: 0 } })
    expect(states(none)).toEqual(['now', 'later', 'later', 'later', 'later'])
    expect(says(none)[0]).toBe('No payment is recorded here.')
    expect(plainSentence(none.line)).toBe('No payment is recorded here. Record the payment on the job’s bills.')
    expect(none.tone).toBe('plain')
    // One lien owes money and one has no payment: each is said, and the sum is the owing lien's alone.
    const mixed = card({ openByJob: { j1: 0, j2: 5160.5 } })
    expect(says(mixed)[0]).toBe('$5,160.50 is still open on 1 of 2 liens’ bills. No payment is recorded on 1 of 2 liens’ jobs.')
    expect(plainSentence(mixed.line)).toBe('$5,160.50 is still open here. Record it on each bill, or type one check.')
    // One lien paid and one with no payment: the paid one moves on, and the other still asks for its payment.
    const onePaid = card({ openByJob: { j1: 0, j2: 0 }, paymentsByJob: { j1: [paid(7420)] }, bank: [CLEARED] })
    expect(says(onePaid)[0]).toBe('No payment is recorded on 1 of 2 liens’ jobs.')
    for (const c of [none, mixed, onePaid]) for (const words of [c.stops[0]!.say, c.line]) expect(plainWordsFailures(plainSentence(words))).toEqual([])
  })

  it('waits for the bank with its day, says nothing is owed today, and offers the funds press', () => {
    const c = card({ ...bothPaid, bank: [AT_BANK] })
    expect(states(c)).toEqual(['done', 'now', 'later', 'later', 'later'])
    expect(says(c)).toEqual(['Paid Nov 24 by check 1184.', 'The bank says Dec 2.', 'After the check clears.', 'After the notary.', 'After recording.'])
    expect(plainSentence(c.line)).toBe('Nothing to do today. The releases wait for the check to clear, about Dec 2.')
    expect(c.clearsYmd).toBe('2026-12-02')
    expect(c.cleared).toBe(false)
    expect(c.offerFunds).toBe(true)
    expect(c.fundsRows.map((r) => r.affidavitId)).toEqual(['a1', 'a2'])
    expect(c.askedRows.map((r) => r.affidavitId)).toEqual(['a1', 'a2'])
  })

  it('says the bank shows no deposit when it shows none, and names the bank’s late day', () => {
    // No deposit at the bank: the seven days have not started, so the stop names no day (punch list #477).
    const none = card(bothPaid)
    expect(none.stops[1]!.state).toBe('now')
    expect(plainSentence(none.stops[1]!.say)).toBe('The bank shows no deposit of the check yet.')
    expect(plainSentence(none.line)).toBe('Nothing to do today. The releases wait for the check to clear.')
    expect(none.clearsYmd).toBeNull()
    expect(none.offerFunds).toBe(true)
    // A week on it still waits: a check in a drawer starts no clock.
    expect(card(bothPaid, '2026-12-02').stops[1]!.state).toBe('now')
    // The bank's day comes sooner than seven days from the deposit: the stop names the seven days.
    expect(plainSentence(card({ ...bothPaid, bank: [{ ...AT_BANK, bankDayYmd: '2026-11-27' }] }).stops[1]!.say)).toBe('Its seven days end Dec 1.')
    const late = card({ ...bothPaid, bank: [AT_BANK] }, '2026-12-03')
    expect(late.stops[1]!.state).toBe('now')
    expect(plainSentence(late.stops[1]!.say)).toBe('The bank said Dec 2. It is not posted yet.')
  })

  it('reads the due day off the written request, beside the clearing day, and turns red once it has passed', () => {
    const asked = { affidavits: facts().affidavits.map((a) => ({ ...a, fields: { releaseAskedYmd: '2026-11-24' } })) }
    const c = card({ ...bothPaid, ...asked, bank: [AT_BANK] }, '2026-11-26')
    expect(c.askedYmd).toBe('2026-11-24')
    expect(c.due).toEqual({ askedYmd: '2026-11-24', dueYmd: '2026-12-04', daysLeft: 8 })
    // The check's wait ends two days before the due day, so the line says so (punch list #477, call 5).
    expect(plainSentence(c.line)).toBe('Nothing to do today. The releases wait for the check to clear, about Dec 2. The releases are due Dec 4. That leaves 8 days. The check’s wait ends Dec 2. That leaves 2 days before the release is due. Ask the bank or counsel.')
    const late = card({ ...bothPaid, ...asked, bank: [AT_BANK] }, '2026-12-06')
    expect(late.due?.daysLeft).toBe(-2)
    expect(late.tone).toBe('red')
    expect(plainSentence(late.line)).toBe('The releases wait for the check to clear, about Dec 2. The releases were due Dec 4. That was 2 days ago.')
  })

  it('moves the second stop to done on a confirmation of the funds, with no press left to offer', () => {
    const confirmed = { affidavits: facts().affidavits.map((a) => ({ ...a, fields: { fundsConfirmed: FUNDS } })) }
    const c = card({ ...bothPaid, ...confirmed, bank: [AT_BANK] })
    expect(states(c)).toEqual(['done', 'done', 'now', 'later', 'later'])
    expect(plainSentence(c.stops[1]!.say)).toBe('Alex Rivera confirmed the funds Nov 26.')
    expect(plainSentence(c.stops[2]!.say)).toBe('2 to make.')
    expect(plainSentence(c.line)).toBe('Make 2 releases. Press Make the release on each lien.')
    expect(c.cleared).toBe(true)
    expect(c.funds).toEqual(FUNDS)
    expect(c.offerFunds).toBe(false)
  })

  it('reads a cleared check, then the releases made, then the county, then the copies', () => {
    const cleared = card({ ...bothPaid, bank: [CLEARED] })
    expect(states(cleared)).toEqual(['done', 'done', 'now', 'later', 'later'])
    expect(plainSentence(cleared.stops[1]!.say)).toBe('Cleared Nov 21.')
    expect(cleared.tone).toBe('amber')

    const oneMade = card({ ...bothPaid, bank: [CLEARED], releases: [{ id: 'r1', job_id: 'j1', created_at: '2026-11-24T18:00:00Z', filed_at: null, recording_number: '2026-0412207', fields: { releasesFilingId: 'a1' } }] })
    expect(states(oneMade)).toEqual(['done', 'done', 'now', 'now', 'later'])
    expect(plainSentence(oneMade.stops[2]!.say)).toBe('1 made, 1 to make.')
    expect(plainSentence(oneMade.stops[3]!.say)).toBe('1 to record, after the notary.')

    const bothMade = card({
      ...bothPaid,
      bank: [CLEARED],
      releases: [
        { id: 'r1', job_id: 'j1', created_at: '2026-11-24T18:00:00Z', filed_at: null, recording_number: '2026-0412207', fields: { releasesFilingId: 'a1' } },
        { id: 'r2', job_id: 'j2', created_at: '2026-11-24T18:00:00Z', filed_at: '2026-12-03', recording_number: '2026-0412208', fields: { releasesFilingId: 'a2', releaseInstrument: '2026-0431955' } },
      ],
    })
    // The recorded release owes its copies now, while the other is still for the county (piece 5).
    expect(states(bothMade)).toEqual(['done', 'done', 'done', 'now', 'now'])
    expect(plainSentence(bothMade.stops[2]!.say)).toBe('All 2 made, 1 notarized.')
    expect(plainSentence(bothMade.stops[4]!.say)).toBe('1 to send.')
    expect(plainSentence(bothMade.stops[3]!.say)).toBe('1 recorded, 1 to record.')
    expect(plainSentence(bothMade.line)).toBe('Sign 1 release before a notary. Then record it at the county.')

    const recorded = card({
      ...bothPaid,
      bank: [CLEARED],
      releases: [
        { id: 'r1', job_id: 'j1', created_at: '2026-11-24T18:00:00Z', filed_at: '2026-12-03', recording_number: '2026-0412207', fields: { releasesFilingId: 'a1' } },
        { id: 'r2', job_id: 'j2', created_at: '2026-11-24T18:00:00Z', filed_at: '2026-12-04', recording_number: '2026-0412208', fields: { releasesFilingId: 'a2' } },
      ],
    })
    expect(states(recorded)).toEqual(['done', 'done', 'done', 'done', 'now'])
    expect(plainSentence(recorded.stops[3]!.say)).toBe('Recorded Dec 4.')
    expect(plainSentence(recorded.line)).toBe('Every lien here is released. Send the stamped copies to the payer.')
    expect(recorded.tone).toBe('green')
    expect(recorded.due).toBeNull()
  })

  it('turns red when the check came back, and holds the releases', () => {
    const c = card({ ...bothPaid, bank: [CAME_BACK] }, '2026-11-26')
    expect(states(c)).toEqual(['done', 'bad', 'bad', 'later', 'later'])
    expect(says(c).slice(1, 3)).toEqual(['The check came back.', 'Held. The check came back.'])
    expect(plainSentence(c.line)).toBe('The check came back. Open the bills and take the payments off.')
    expect(c.tone).toBe('red')
    expect(c.offerFunds).toBe(false)
  })

  it('does not offer the funds press on a check the bank could not read', () => {
    const c = card({ ...bothPaid, bank: [{ ...AT_BANK, status: 'failed', failureReason: null }] })
    expect(c.stops[1]!.state).toBe('bad')
    expect(plainSentence(c.stops[1]!.say)).toBe('The bank could not read the check. Deposit it again.')
    expect(c.offerFunds).toBe(false)
  })

  it('keeps every sentence to plain words', () => {
    const cards = [card(), card({ ...bothPaid, bank: [AT_BANK] }), card({ ...bothPaid, bank: [CAME_BACK] }), card(bothPaid), card({ ...bothPaid, bank: [CLEARED] }, '2026-12-06')]
    for (const c of cards) {
      for (const s of c.stops) expect(plainWordsFailures(plainSentence(s.say))).toEqual([])
      expect(plainWordsFailures(plainSentence(c.line))).toEqual([])
    }
    for (const words of Object.values(PAYOFF_CARD_WORDS)) if (typeof words === 'string' && /\.$/.test(words)) expect(plainWordsFailures(words)).toEqual([])
  })
})

describe('a release on a check that came back (punch list #435, piece 6)', () => {
  const release = (id: string, job: string, affidavit: string, filedAt: string | null) => ({ id, job_id: job, created_at: '2026-11-24T18:00:00Z', filed_at: filedAt, recording_number: null, fields: { releasesFilingId: affidavit } })

  it('turns the county stop red for a saved release, and tells the office not to record it', () => {
    const c = card({ ...bothPaid, bank: [CAME_BACK], releases: [release('r1', 'j1', 'a1', null), release('r2', 'j2', 'a2', null)] }, '2026-11-26')
    expect(states(c)).toEqual(['done', 'bad', 'bad', 'bad', 'later'])
    expect(says(c)[3]).toBe('Do not record. The check came back.')
    expect(plainSentence(c.line)).toBe('The check came back. Open the bills and take the payments off.')
    expect(c.tone).toBe('red')
  })

  it('says a recorded release is counsel’s, and offers no copies to send', () => {
    const c = card({ ...bothPaid, bank: [CAME_BACK], releases: [release('r1', 'j1', 'a1', '2026-11-25'), release('r2', 'j2', 'a2', '2026-11-25')] }, '2026-11-26')
    expect(states(c)).toEqual(['done', 'bad', 'bad', 'done', 'later'])
    expect(plainSentence(c.line)).toBe('The check came back. Open the bills and take the payments off. 2 releases are already recorded. Ask counsel.')
    expect(plainWordsFailures(plainSentence(c.line))).toEqual([])
    expect(c.tone).toBe('red')
  })
})

describe('the clearing day is the payoff check’s alone (punch list #435, the walk of 2026-11-26)', () => {
  // An earlier part payment by check 0907, long cleared. Both liens still owe.
  const old = { amount: 500, paid_on: '2026-06-18', payment_type: 'Check', reference_number: '0907' }
  const stillOwing = { openByJob: { j1: 6920, j2: 5160.5 }, paymentsByJob: { j1: [old] } }

  it('names no clearing day while every lien still waits on the money, whatever an older check did', () => {
    const c = card(stillOwing)
    expect(states(c)).toEqual(['now', 'later', 'later', 'later', 'later'])
    expect(c.clearsYmd).toBeNull()
    expect(c.cleared).toBe(false)
    // The same holds for an older check the bank still holds: stop 2 says the money comes first.
    expect(card({ ...stillOwing, paymentsByJob: { j1: [{ ...old, paid_on: '2026-11-23' }] } }).clearsYmd).toBeNull()
  })

  it('takes the day from the liens that are paid, and not from one still on the money', () => {
    const c = card({ openByJob: { j1: 6920, j2: 0 }, paymentsByJob: { j1: [old], j2: [paid(5160.5)] }, bank: [AT_BANK] })
    expect(c.clearsYmd).toBe('2026-12-02')
    const cleared = card({ openByJob: { j1: 6920, j2: 0 }, paymentsByJob: { j1: [old], j2: [paid(5160.5)] }, bank: [CLEARED] })
    expect(cleared.clearsYmd).toBe('2026-11-21')
    expect(cleared.cleared).toBe(true)
  })
})

describe('a release held on its mark alone (punch list #435, the returned check’s mark)', () => {
  const MARK = { ymd: '2026-11-25', check: '1184', caseId: 'dep1', by: 'u1', at: '2026-11-25T15:00:00Z' }
  const release = (id: string, job: string, affidavit: string, filedAt: string | null) => ({ id, job_id: job, created_at: '2026-11-24T18:00:00Z', filed_at: filedAt, recording_number: null, fields: { releasesFilingId: affidavit, moneyCameBack: MARK } })

  it('stays red once the payments are off the jobs, and asks for a payment that holds', () => {
    const c = card({ releases: [release('r1', 'j1', 'a1', null), release('r2', 'j2', 'a2', '2026-11-25')] }, '2026-11-26')
    expect(c.tone).toBe('red')
    expect(c.stops[3]!.state).toBe('bad')
    expect(plainSentence(c.line)).toBe('The check came back. Record a payment that holds before a release goes out. 1 release is already recorded. Ask counsel.')
    expect(plainWordsFailures(plainSentence(c.line))).toEqual([])
    expect(c.copiesRows).toEqual([])
  })
})

describe('the notary and the copies (punch list #435, piece 5)', () => {
  const release = (id: string, job: string, affidavit: string, filedAt: string | null, more: Record<string, unknown> = {}) => ({ id, job_id: job, created_at: '2026-11-24T18:00:00Z', filed_at: filedAt, recording_number: null, fields: { releasesFilingId: affidavit, ...more } })
  const SENT = { by: 'u1', name: 'Alex Rivera', at: '2026-12-05T16:00:00Z' }

  it('says how many releases are notarized on the third stop', () => {
    const none = card({ ...bothPaid, bank: [CLEARED], releases: [release('r1', 'j1', 'a1', null), release('r2', 'j2', 'a2', null)] })
    expect(plainSentence(none.stops[2]!.say)).toBe('All 2 made.')
    const one = card({ ...bothPaid, bank: [CLEARED], releases: [release('r1', 'j1', 'a1', null, { notarizedYmd: '2026-11-24' }), release('r2', 'j2', 'a2', null)] })
    expect(plainSentence(one.stops[2]!.say)).toBe('All 2 made, 1 notarized.')
    const both = card({ ...bothPaid, bank: [CLEARED], releases: [release('r1', 'j1', 'a1', null, { notarizedYmd: '2026-11-24' }), release('r2', 'j2', 'a2', null, { notarizedYmd: '2026-11-24' })] })
    expect(plainSentence(both.stops[2]!.say)).toBe('All 2 made and notarized.')
  })

  it('keeps the copies’ day on each recorded release that owes them, and counts the ones sent', () => {
    const c = card({ ...bothPaid, bank: [CLEARED], releases: [release('r1', 'j1', 'a1', '2026-12-03', { copiesSent: { ...SENT, ymd: '2026-12-05' } }), release('r2', 'j2', 'a2', '2026-12-04')] }, '2026-12-06')
    expect(c.copiesRows.map((r) => r.affidavitId)).toEqual(['a2'])
    expect(c.stops[4]!.state).toBe('now')
    expect(plainSentence(c.stops[4]!.say)).toBe('1 sent, 1 to send.')
    expect(c.copiesRows[0]!.step.releaseId).toBe('r2')
    expect(c.copiesRows[0]!.step.releaseFields).toEqual({ releasesFilingId: 'a2' })
  })

  it('ticks the fifth stop once every release’s copies are out', () => {
    const c = card({ ...bothPaid, bank: [CLEARED], releases: [release('r1', 'j1', 'a1', '2026-12-03', { copiesSent: { ...SENT, ymd: '2026-12-05' } }), release('r2', 'j2', 'a2', '2026-12-04', { copiesSent: { ...SENT, ymd: '2026-12-06' } })] }, '2026-12-06')
    expect(c.copiesRows).toEqual([])
    expect(c.stops[4]!.state).toBe('done')
    expect(plainSentence(c.stops[4]!.say)).toBe('Sent Dec 6.')
  })

  it('asks for no copies of a release the county recorded more than thirty days ago', () => {
    const c = card({ ...bothPaid, bank: [CLEARED], releases: [release('r1', 'j1', 'a1', '2026-10-01'), release('r2', 'j2', 'a2', '2026-10-01')] }, '2026-12-06')
    expect(c.copiesRows).toEqual([])
    expect(c.stops[4]!.state).toBe('later')
  })
})

describe('the due day', () => {
  it('is ten days after the written request, and counts the days left', () => {
    expect(releaseDue('2026-11-24', '2026-11-26')).toEqual({ askedYmd: '2026-11-24', dueYmd: '2026-12-04', daysLeft: 8 })
    expect(releaseDue('', TODAY)).toBeNull()
    expect(releaseDue('Nov 24', TODAY)).toBeNull()
  })

  it('says it in plain words for one release or several, today, and past', () => {
    expect(plainSentence(releaseDueWords({ askedYmd: '2026-11-24', dueYmd: '2026-12-04', daysLeft: 1 }, 1))).toBe('The release is due Dec 4. That leaves 1 day.')
    expect(plainSentence(releaseDueWords({ askedYmd: '2026-11-24', dueYmd: '2026-12-04', daysLeft: 0 }, 3))).toBe('The releases are due today.')
    expect(plainSentence(releaseDueWords({ askedYmd: '2026-11-24', dueYmd: '2026-12-04', daysLeft: -1 }, 1))).toBe('The release was due Dec 4. That was 1 day ago.')
  })
})

describe('who may confirm the funds', () => {
  it('is a leader, a controller or a dev, the owner’s answer of 2026-11-25', () => {
    expect([...FUNDS_CONFIRM_ROLES].sort()).toEqual(['controller', 'dev', 'master_technician'])
    expect(canConfirmFunds('master_technician')).toBe(true)
    expect(canConfirmFunds('controller')).toBe(true)
    expect(canConfirmFunds('dev')).toBe(true)
    expect(canConfirmFunds('assistant')).toBe(false)
    expect(canConfirmFunds(null)).toBe(false)
  })
})

describe('the confirmation names its payment (finding 1007)', () => {
  const who = { id: 'u1', name: 'Alex Rivera' }
  const paidAs = (id: string, amount: number) => ({ ...paid(amount), id })

  it('writes one confirmation for each payment the liens wait on, each naming its own', () => {
    const bank = rows({ openByJob: { j1: 0, j2: 0 }, paymentsByJob: { j1: [paidAs('p1', 7420)], j2: [paidAs('p2', 5160.5)] }, bank: [AT_BANK] })
    const writes = fundsWrites(lienPayoffCard(bank, TODAY).fundsRows, who, ' the funds are good ', FUNDS.at)
    expect(writes.map((w) => [w.rows.map((r) => r.affidavitId), w.funds])).toEqual([
      [['a1'], { ...FUNDS, paymentId: 'p1' }],
      [['a2'], { ...FUNDS, paymentId: 'p2' }],
    ])
  })

  it('offers the press again once the payment a confirmation named is off the job', () => {
    const named = { fundsConfirmed: { ...FUNDS, paymentId: 'p1' } }
    const with_ = (id: string) => card({ openByJob: { j1: 0, j2: 0 }, paymentsByJob: { j1: [paidAs(id, 7420)], j2: [paidAs(id, 5160.5)] }, bank: [AT_BANK], affidavits: facts().affidavits.map((a) => ({ ...a, fields: named })) })
    expect(with_('p1')).toMatchObject({ offerFunds: false, funds: { paymentId: 'p1' } })
    expect(with_('p2')).toMatchObject({ offerFunds: true, funds: null })
  })
})
