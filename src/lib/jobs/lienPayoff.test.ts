import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { plainWordsFailures } from '../plainWords'
import type { BankCheck } from './checkCleared'
import {
  LIEN_PAYOFF_STEPS,
  lastPayment,
  lienPayoffBills,
  lienPayoffOtherLine,
  lienPayoffPlaceHeadline,
  lienPayoffPlaces,
  lienPayoffStep,
  lienPayoffStepState,
  lienPayoffStrip,
  lienPlaceKey,
  payWayWords,
  releaseForAffidavit,
  releaseHeldShort,
  type LienPayoffAffidavit,
  type LienPayoffFacts,
  type LienPayoffJob,
  type LienPayoffPayment,
  type LienPayoffRelease,
  type LienPayoffRow,
} from './lienPayoff'

// Every name, address, job, instrument and amount here is made up.
const TODAY = '2026-11-24'
const aff = (over: Partial<LienPayoffAffidavit> = {}): LienPayoffAffidavit => ({ id: 'a1', job_id: 'j1', amount: 7420, county: 'Travis', recording_number: '2026-0412207', filed_at: '2026-11-09', ...over })
const rel = (over: Partial<LienPayoffRelease> = {}): LienPayoffRelease => ({ id: 'r1', job_id: 'j1', created_at: '2026-11-24T18:00:00Z', filed_at: null, recording_number: '2026-0412207', fields: {}, ...over })
const check = (over: Partial<LienPayoffPayment> = {}): LienPayoffPayment => ({ amount: 7420, paid_on: '2026-11-24', payment_type: 'Check', reference_number: '1184', ...over })
/** The bank's deposit of check 1184: $16,455.50, deposited Nov 24, the bank's day Dec 2. */
const bank = (over: Partial<BankCheck> = {}): BankCheck => ({ id: 'b1', amount: 16455.5, status: 'pending', depositedYmd: '2026-11-24', postedYmd: null, bankDayYmd: '2026-12-02', checkNumber: '01184', failureReason: null, ...over })
const step = (over: Partial<Parameters<typeof lienPayoffStep>[0]> = {}) => lienPayoffStep({ affidavit: aff(), releases: [], affidavitsOnJob: 1, open: 0, payments: [], todayYmd: TODAY, ...over })

describe('lienPayoffStep', () => {
  it('asks for the payment while the bills still owe', () => {
    const s = step({ open: 7420 })
    expect(s.step).toBe('money')
    expect(plainSentence(s.say)).toBe('$7,420.00 is still open on this job’s bills.')
    expect(s.press).toEqual({ label: 'Record the payment ›', door: 'bill' })
    expect(s.warn).toBeNull()
  })

  it('says a check is held for the bills, and takes the payment press away when it covers them', () => {
    // Punch list #437, piece 3: nothing is counted, so the lien stays on the money and the line says where the check is.
    const say = 'Check 1184 is at the bank. It clears Dec 2. The release waits for it.'
    const whole = step({ open: 7420, held: { amount: 7420, say } })
    expect(whole).toMatchObject({ step: 'money', press: null, warn: say, warnTone: 'amber', heldCheck: true })
    expect(plainSentence(whole.say)).toBe('$7,420.00 is still open on this job’s bills.')
    // A check held for part of what is open leaves the press for the rest.
    const part = step({ open: 7420, held: { amount: 4420, say } })
    expect(part).toMatchObject({ step: 'money', warn: say, heldCheck: true })
    expect(part.press).toEqual({ label: 'Record the payment ›', door: 'bill' })
    // No hold, or one with nothing on this job, changes nothing.
    expect(step({ open: 7420, held: { amount: 0, say } }).heldCheck).toBeUndefined()
    expect(step({ open: 7420, held: null }).warn).toBeNull()
  })

  it('says part paid when money came in and the lien is not covered', () => {
    const s = step({ open: 1455.5, payments: [check({ amount: 5964.5 })] })
    expect(s.step).toBe('money')
    expect(plainSentence(s.say)).toBe('Part paid. $1,455.50 is still open on this job’s bills.')
  })

  it('owes the release once the bills read paid by money that needs no bank', () => {
    const card = step({ payments: [check({ payment_type: 'Card (external)', reference_number: null })] })
    expect(card.step).toBe('release')
    expect(plainSentence(card.say)).toBe('Paid Nov 24 by card. The release is owed.')
    expect(card.warn).toBeNull()
    expect(card.press).toEqual({ label: 'Make the release ›', door: 'release' })
  })

  it('offers no release while the bank has not cleared the check', () => {
    const s = step({ payments: [check()], bank: [bank()] })
    expect(s.step).toBe('bank')
    expect(plainSentence(s.say)).toBe('Paid Nov 24 by check 1184.')
    expect(plainSentence(s.warn ?? '')).toBe('Check 1184 is at the bank. The bank says it clears Dec 2. The release waits until then.')
    expect(s.warnTone).toBe('amber')
    expect(s.press).toBeNull()
    // Posted is not cleared: the bank's own day still rules.
    const posted = step({ payments: [check()], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-01' })
    expect(posted.step).toBe('bank')
    expect(plainSentence(posted.warn ?? '')).toBe('The bank posted check 1184 on Nov 25. It can still come back until Dec 2. The release waits until then.')
  })

  it('owes the release the day the bank clears the check', () => {
    const s = step({ payments: [check()], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-02' })
    expect(s.step).toBe('release')
    expect(plainSentence(s.say)).toBe('Paid Nov 24 by check 1184. The release is owed.')
    expect(s.warn).toBeNull()
    expect(s.press).toEqual({ label: 'Make the release ›', door: 'release' })
  })

  it('waits for the bank when it shows no deposit of the check, and never clears it by the calendar (punch list #477)', () => {
    const s = step({ payments: [check()] })
    expect(s.step).toBe('bank')
    expect(plainSentence(s.warn ?? '')).toBe('The bank shows no deposit of check 1184. Its seven days start when the bank shows it. The release waits for the bank.')
    expect(step({ payments: [check()], todayYmd: '2026-12-01' }).step).toBe('bank')
    expect(step({ payments: [check()], todayYmd: '2026-12-24' }).step).toBe('bank')
  })

  it('opens the bills in red when the check came back', () => {
    const s = step({ payments: [check()], bank: [bank({ status: 'failed', failureReason: 'Insufficient funds' })] })
    expect(s.step).toBe('bank')
    expect(plainSentence(s.warn ?? '')).toBe('Check 1184 came back. The bank said insufficient funds. The release waits for a payment that holds.')
    expect(s.warnTone).toBe('red')
    expect(s.press).toEqual({ label: 'Open the bills ›', door: 'bill' })
  })

  it('never reads paid on bills alone: with nothing open and no payment the lien stays on the money (punch list #477, finding 810)', () => {
    const s = step()
    expect(s.step).toBe('money')
    expect(s.noPayment).toBe(true)
    expect(plainSentence(s.say)).toBe('No payment is recorded on this job.')
    expect(s.press).toEqual({ label: 'Record the payment ›', door: 'bill' })
    expect(s.warn).toBeNull()
    expect(plainWordsFailures(plainSentence(s.say))).toEqual([])
    // A payment with no day or no amount is no payment: the last payment is the newest one that has both.
    expect(step({ payments: [check({ paid_on: null })] }).step).toBe('money')
    // Money still open reads as before, and does not carry the mark.
    expect(step({ open: 7420 }).noPayment).toBeUndefined()
  })

  it('leaves a lien that already has a release where it was, payment or not (finding 810)', () => {
    expect(step({ releases: [rel()] }).step).toBe('county')
    expect(step({ releases: [rel({ filed_at: '2026-11-25' })] }).step).toBe('done')
  })

  it('sends a saved release to the county, and names money still owed in red', () => {
    const s = step({ releases: [rel()], payments: [check()] })
    expect(s.step).toBe('county')
    expect(plainSentence(s.say)).toBe('The release was made Nov 24. Sign it before a notary. Then record it at the county.')
    expect(s.press).toEqual({ label: 'Record the county’s stamp ›', door: 'release' })
    expect(s.releaseId).toBe('r1')
    // A release that went out with money open on a reason is not held: it keeps the county's step and the red line.
    const owes = step({ releases: [rel({ fields: { releasedUnpaidReason: 'ZZ Test: the owner settled the rest' } })], open: 300 })
    expect(owes.step).toBe('county')
    expect(owes.warnTone).toBe('red')
    expect(plainSentence(owes.warn ?? '')).toBe('$300.00 is still open on this job’s bills.')
  })

  it('holds a saved release when the bills owe again, and does not count the lien as paid (finding 985)', () => {
    // The payment was taken off after the release was saved: the tab holds it (`releaseSavedHold`), and so does the row.
    const held = step({ releases: [rel()], open: 300 })
    expect(held.step).toBe('money')
    expect(held.savedHeld).toBe(true)
    expect(plainSentence(held.say)).toBe('The release was made Nov 24. It is held. Do not sign it or record it yet.')
    expect(held.warnTone).toBe('red')
    expect(plainSentence(held.warn ?? '')).toBe('Held. $300.00 is open on this job’s bills again. Record the payment first.')
    expect(held.press).toEqual({ label: 'Record the payment ›', door: 'bill' })
    // The release stays on the row, so the day's run still finds it and holds it.
    expect(held.releaseId).toBe('r1')
    // Nothing is ticked: the lien is on the first step again.
    expect(lienPayoffStepState(held.step, 'money')).toBe('now')
    expect(lienPayoffStepState(held.step, 'release')).toBe('later')
    expect(plainWordsFailures(plainSentence(held.say))).toEqual([])
    expect(plainWordsFailures(plainSentence(held.warn ?? ''))).toEqual([])
    // One rule for the tab, the run and the row.
    expect(releaseHeldShort(300, {})).toBe(true)
    expect(releaseHeldShort(0, {})).toBe(false)
    expect(releaseHeldShort(300, { releasedUnpaidReason: 'ZZ Test reason' })).toBe(false)
    // A recorded release is never held: the county's record stands.
    expect(step({ releases: [rel({ filed_at: '2026-12-03' })], open: 300 }).step).toBe('done')
  })

  it('counts a job’s open amount once on the place’s line, however many liens it has there (card #479, run 24)', () => {
    const row = (id: string, jobId: string, open: number) => ({ affidavitId: id, jobId, open, step: { step: 'money', noPayment: false } }) as unknown as LienPayoffRow
    // Two liens on one job that owes 100, and one lien on a job that owes 50: 150, never 250.
    expect(plainSentence(lienPayoffPlaceHeadline([row('a', 'j1', 100), row('b', 'j1', 100), row('c', 'j2', 50)]))).toBe('3 liens on record here. $150.00 pays them off.')
  })

  it('says a held release on the place’s line and counts its lien with the money (finding 985)', () => {
    const row = (id: string, s: Partial<LienPayoffRow['step']>, open: number) => ({ affidavitId: id, jobId: id, open, step: { step: 'money', noPayment: false, ...s } }) as unknown as LienPayoffRow
    const line = lienPayoffPlaceHeadline([row('a', {}, 100), row('b', { savedHeld: true }, 100)])
    expect(plainSentence(line)).toBe('2 liens on record here. $200.00 pays them off. 1 saved release is held until then.')
    expect(plainWordsFailures(plainSentence(line))).toEqual([])
    expect(plainSentence(lienPayoffPlaceHeadline([row('a', { savedHeld: true }, 100), row('b', { savedHeld: true }, 50)]))).toBe('2 liens on record here. $150.00 pays them off. 2 saved releases are held until then.')
  })

  it('is released once the release carries the county’s day, with its own instrument when it has one', () => {
    const s = step({ releases: [rel({ filed_at: '2026-12-03', fields: { releasesFilingId: 'a1', releaseInstrument: '2026-0431955' } })] })
    expect(s.step).toBe('done')
    expect(plainSentence(s.say)).toBe('Released. The county recorded it Dec 3 as 2026-0431955.')
    expect(s.press).toBeNull()
    expect(plainSentence(step({ releases: [rel({ filed_at: '2026-12-03' })] }).say)).toBe('Released. The county recorded it Dec 3.')
  })

  it('keeps every sentence to plain words', () => {
    const all = [
      step({ open: 7420 }),
      step({ open: 1455.5, payments: [check({ amount: 5964.5 })] }),
      step({ payments: [check()] }),
      step({ payments: [check()], bank: [bank()] }),
      step({ payments: [check()], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })] }),
      step({ payments: [check()], bank: [bank()], todayYmd: '2026-12-03' }),
      step({ payments: [check()], bank: [bank({ status: 'failed', failureReason: 'There was an issue with this transaction' })] }),
      step({ payments: [check()], bank: [bank({ status: 'failed', failureReason: 'Insufficient funds' })] }),
      step({ payments: [check({ payment_type: 'Cash', reference_number: null })] }),
      step(),
      step({ releases: [rel()], open: 300 }),
      step({ releases: [rel({ filed_at: '2026-12-03', fields: { releaseInstrument: '2026-0431955' } })] }),
    ]
    for (const s of all) for (const line of [s.say, s.warn]) if (line) expect(plainWordsFailures(plainSentence(line))).toEqual([])
  })
})

describe('releaseForAffidavit', () => {
  it('takes the release that names the affidavit, over one that only shares the job', () => {
    const named = rel({ id: 'r2', fields: { releasesFilingId: 'a2' }, recording_number: 'x' })
    expect(releaseForAffidavit(aff({ id: 'a2' }), [rel(), named], 2)?.id).toBe('r2')
  })

  it('matches an older release by the instrument number it copied', () => {
    expect(releaseForAffidavit(aff(), [rel({ recording_number: ' 2026-0412207 ' })], 2)?.id).toBe('r1')
  })

  it('never hands a job’s loose release to the second of two liens', () => {
    const loose = rel({ recording_number: '' })
    expect(releaseForAffidavit(aff(), [loose], 1)?.id).toBe('r1')
    expect(releaseForAffidavit(aff(), [loose], 2)).toBeNull()
    expect(releaseForAffidavit(aff({ id: 'a2', recording_number: '2026-0412208' }), [rel()], 2)).toBeNull()
  })

  it('ignores another job’s release, and takes the newest of two', () => {
    expect(releaseForAffidavit(aff(), [rel({ job_id: 'j9' })], 1)).toBeNull()
    expect(releaseForAffidavit(aff(), [rel({ id: 'old', created_at: '2026-11-20T00:00:00Z' }), rel({ id: 'new' })], 1)?.id).toBe('new')
  })
})

describe('the small readers', () => {
  it('finds the newest dated payment', () => {
    expect(lastPayment([check({ paid_on: '2026-11-01' }), check({ paid_on: '2026-11-24', reference_number: '9' }), check({ paid_on: null }), check({ amount: 0, paid_on: '2026-12-30' })])?.reference_number).toBe('9')
    expect(lastPayment([])).toBeNull()
  })

  it('names a check applied from the bank’s row by the number the bank read, never by the bank’s id', () => {
    const applied = check({ payment_type: 'checkDeposit', reference_number: '0a1b2c3d-1111-11f1-8aaa-0123456789ab', mercury_transaction_id: 'b1' })
    const posted = step({ payments: [applied], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-01' })
    expect(posted.step).toBe('bank')
    expect(posted.paid).toEqual({ ymd: '2026-11-24', way: 'check 01184' })
    expect(plainSentence(posted.say)).toBe('Paid Nov 24 by check 01184.')
    expect(plainSentence(posted.warn ?? '')).toBe('The bank posted check 01184 on Nov 25. It can still come back until Dec 2. The release waits until then.')
    const back = step({ releases: [rel()], payments: [applied], bank: [bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })], todayYmd: '2026-12-01' })
    expect(JSON.stringify([posted, back])).not.toContain('0a1b2c3d')
    expect(JSON.stringify(back)).toContain('01184')
  })

  it('says how the money came', () => {
    expect(payWayWords({ payment_type: 'Check', reference_number: ' 1184 ' })).toBe('check 1184')
    expect(payWayWords({ payment_type: 'checkDeposit', reference_number: null })).toBe('check')
    // A payment applied from a bank row keeps the bank's id as its reference: the bank's own read of the check names it.
    expect(payWayWords({ payment_type: 'checkDeposit', reference_number: '0a1b2c3d-1111-11f1-8aaa-0123456789ab' })).toBe('check')
    expect(payWayWords({ payment_type: 'checkDeposit', reference_number: '0a1b2c3d-1111-11f1-8aaa-0123456789ab' }, { checkNumber: '01184' })).toBe('check 01184')
    expect(payWayWords({ payment_type: 'Check', reference_number: '1184' }, { checkNumber: '01184' })).toBe('check 1184')
    expect(payWayWords({ payment_type: 'Cash', reference_number: null })).toBe('cash')
    expect(payWayWords({ payment_type: 'ACH', reference_number: null })).toBe('bank transfer')
    expect(payWayWords({ payment_type: 'Other', reference_number: null })).toBe('')
    expect(payWayWords({ payment_type: null, reference_number: null })).toBe('')
  })

  it('keys one place however its jobs spell it', () => {
    const one = lienPlaceKey('212 Larkspur Ct, Austin, TX 78701')
    expect(lienPlaceKey('212 Larkspur Court Austin, TX')).toBe(one)
    expect(lienPlaceKey('212 N. Larkspur Ct')).toBe(one)
    expect(lienPlaceKey('214 Larkspur Ct, Austin')).not.toBe(one)
    expect(lienPlaceKey('')).toBe('')
  })

  it('reads the three steps against where a lien stands', () => {
    expect(LIEN_PAYOFF_STEPS.map((s) => lienPayoffStepState('release', s.key))).toEqual(['done', 'now', 'later'])
    expect(LIEN_PAYOFF_STEPS.map((s) => lienPayoffStepState('done', s.key))).toEqual(['done', 'done', 'done'])
    expect(LIEN_PAYOFF_STEPS.map((s) => lienPayoffStepState('money', s.key))).toEqual(['now', 'later', 'later'])
  })
})

describe('lienPayoffPlaces and the strip', () => {
  const job = (id: string, n: string, address: string, customer = 'c1', name = 'Marisol Okafor'): LienPayoffJob => ({ id, hcp_number: null, click_number: n, job_name: `Okafor ${n}`, job_address: address, customer_id: customer, customer_name: name })
  const facts = (over: Partial<LienPayoffFacts> = {}): LienPayoffFacts => ({
    affidavits: [
      aff({ id: 'a1', job_id: 'j1', amount: 7420, recording_number: '2026-0412207' }),
      aff({ id: 'a2', job_id: 'j2', amount: 5160.5, recording_number: '2026-0412208' }),
      aff({ id: 'a3', job_id: 'j3', amount: 3875, recording_number: '2026-0412209' }),
      aff({ id: 'a4', job_id: 'j4', amount: 900, recording_number: '2026-0500001' }),
      aff({ id: 'draft', job_id: 'j1', filed_at: null }),
    ],
    releases: [],
    jobs: [job('j1', '2041', '212 Larkspur Court, Austin, TX'), job('j2', '2058', '212 Larkspur Ct Austin TX'), job('j3', '2063', '212 Larkspur Ct, Austin'), job('j4', '1987', '40 Calloway Road, Bastrop', 'c2', 'Calloway Homes')],
    openByJob: { j1: 7420, j2: 5160.5, j3: 3875, j4: 900 },
    paymentsByJob: {},
    todayYmd: TODAY,
    ...over,
  })

  it('groups the filed liens of one place and says what pays them off', () => {
    const places = lienPayoffPlaces(facts())
    expect(places.map((p) => [p.payer, p.rows.length])).toEqual([
      ['Marisol Okafor', 3],
      ['Calloway Homes', 1],
    ])
    expect(plainSentence(places[0]!.headline)).toBe('3 liens on record here. $16,455.50 pays them off.')
    expect(plainSentence(places[1]!.headline)).toBe('1 lien on record here. $900.00 pays it off.')
    expect(places[0]!.rows.map((r) => r.jobNumber)).toEqual(['2041', '2058', '2063'])
    expect(lienPayoffStrip(places)).toMatchObject({ owed: 0, county: 0, onRecord: 4, tone: 'plain' })
    expect(plainSentence(lienPayoffStrip(places).say ?? '')).toBe('4 filed liens on record.')
  })

  it('keeps a place with nothing open and no payment on the money, and names no sum that pays it off (punch list #477, finding 810)', () => {
    const none = lienPayoffPlaces(facts({ openByJob: { j1: 0, j2: 0, j3: 0, j4: 900 } }))
    const okafor = none.find((p) => p.payer === 'Marisol Okafor')!
    expect(okafor.rows.map((r) => r.step.step)).toEqual(['money', 'money', 'money'])
    expect(plainSentence(okafor.headline)).toBe('3 liens on record here. No payment is recorded.')
    // No release is owed there, so the strip counts none and the place is not lifted over one that owes money.
    expect(lienPayoffStrip(none)).toMatchObject({ owed: 0, onRecord: 4 })
    const mixed = lienPayoffPlaces(facts({ openByJob: { j1: 7420, j2: 0, j3: 0, j4: 900 } })).find((p) => p.payer === 'Marisol Okafor')!
    expect(plainSentence(mixed.headline)).toBe('1 lien on record here. $7,420.00 pays it off. 2 more have no payment recorded.')
    for (const p of [okafor, mixed]) expect(plainWordsFailures(plainSentence(p.headline))).toEqual([])
  })

  it('lifts a paid place to the top and counts its releases owed', () => {
    const places = lienPayoffPlaces(
      // Paid by transfer: nothing waits at the bank. A check with no deposit there would hold both (punch list #477).
      facts({ openByJob: { j1: 0, j2: 0, j3: 1455.5, j4: 900 }, paymentsByJob: { j1: [check({ paid_on: '2026-11-10', payment_type: 'ACH', reference_number: null })], j2: [check({ amount: 5160.5, paid_on: '2026-11-10', payment_type: 'ACH', reference_number: null })], j3: [check({ amount: 2419.5 })] } }),
    )
    expect(places[0]!.payer).toBe('Marisol Okafor')
    expect(places[0]!.rows.map((r) => r.step.step)).toEqual(['release', 'release', 'money'])
    expect(plainSentence(places[0]!.headline)).toBe('1 lien on record here. $1,455.50 pays it off. 2 more are paid.')
    const strip = lienPayoffStrip(places)
    expect(strip).toMatchObject({ owed: 2, onRecord: 2, tone: 'amber' })
    expect(plainSentence(strip.say ?? '')).toBe('2 liens are paid and still on record.')
  })

  it('walks a place through the county to released', () => {
    const paid = { openByJob: { j1: 0, j2: 0, j3: 0, j4: 900 } }
    const out = lienPayoffPlaces(facts({ ...paid, releases: [rel({ id: 'r1', job_id: 'j1' }), rel({ id: 'r2', job_id: 'j2', recording_number: '2026-0412208' }), rel({ id: 'r3', job_id: 'j3', recording_number: '2026-0412209' })] }))
    expect(plainSentence(out[0]!.headline)).toBe('3 releases wait for the county’s stamp.')
    expect(plainSentence(lienPayoffStrip(out).say ?? '')).toBe('3 releases wait for the county’s stamp.')
    const done = lienPayoffPlaces(
      facts({ ...paid, openByJob: { j1: 0, j2: 0, j3: 0, j4: 0 }, releases: ['j1', 'j2', 'j3', 'j4'].map((j, i) => rel({ id: `r${i}`, job_id: j, recording_number: '', filed_at: '2026-12-03' })) }),
    )
    expect(done.every((p) => p.rows.every((r) => r.step.step === 'done'))).toBe(true)
    expect(plainSentence(done.find((p) => p.payer === 'Marisol Okafor')!.headline)).toBe('Every lien here is released.')
    expect(plainSentence(lienPayoffStrip(done).say ?? '')).toBe('Every filed lien is released.')
  })

  it('keeps one place when its jobs sit under two customers, and names both', () => {
    const f = facts()
    const places = lienPayoffPlaces({ ...f, jobs: f.jobs.map((j) => (j.id === 'j3' ? { ...j, customer_id: 'c9', customer_name: 'Bright Fork Builders' } : j)) })
    expect(places.map((p) => [p.payer, p.rows.length])).toEqual([
      ['Marisol Okafor, Bright Fork Builders', 3],
      ['Calloway Homes', 1],
    ])
  })

  it('shows money open at a liened place on a job with no lien, and keeps it out of what pays the liens off', () => {
    const f = facts()
    const trip = { id: 'j9', hcp_number: null, click_number: '2071', job_name: 'Okafor trip charge', job_address: '212 Larkspur Ct, Austin', customer_id: 'c1', customer_name: 'Marisol Okafor' }
    const elsewhere = { ...trip, id: 'j8', click_number: '2099', job_address: '9 Other Road, Austin' }
    const paidUp = { ...trip, id: 'j7', click_number: '2100' }
    const places = lienPayoffPlaces({ ...f, otherJobs: [trip, elsewhere, paidUp, f.jobs[0]!], openByJob: { ...f.openByJob, j9: 640, j8: 500, j7: 0 } })
    const here = places.find((p) => p.payer === 'Marisol Okafor')!
    expect(here.other).toEqual([{ jobId: 'j9', jobNumber: '2071', jobName: 'Okafor trip charge', open: 640 }])
    expect(plainSentence(here.headline)).toBe('3 liens on record here. $16,455.50 pays them off.')
    expect(plainSentence(lienPayoffOtherLine(here.other) ?? '')).toBe('$640.00 more is open here on 2071. It is not liened.')
    expect(lienPayoffOtherLine([])).toBeNull()
    expect(places.find((p) => p.payer === 'Calloway Homes')!.other).toEqual([])
  })

  it('holds a place paid by a check the bank has not cleared, and counts it on the strip', () => {
    const paidByCheck = { openByJob: { j1: 0, j2: 0, j3: 0, j4: 900 }, paymentsByJob: { j1: [check()], j2: [check({ amount: 5160.5 })], j3: [check({ amount: 3875 })] }, bank: [bank()] }
    const places = lienPayoffPlaces(facts(paidByCheck))
    const here = places.find((p) => p.payer === 'Marisol Okafor')!
    expect(here.rows.map((r) => r.step.step)).toEqual(['bank', 'bank', 'bank'])
    expect(plainSentence(here.headline)).toBe('Paid by a check that has not cleared. 3 releases wait for the bank.')
    expect(places[0]).toBe(here)
    const strip = lienPayoffStrip(places)
    expect(strip).toMatchObject({ owed: 0, bank: 3, onRecord: 1, tone: 'plain' })
    expect(plainSentence(strip.say ?? '')).toBe('3 paid liens wait for the bank to clear a check.')
    // The day the bank clears it, the three releases are owed.
    const cleared = lienPayoffPlaces(facts({ ...paidByCheck, bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-02' }))
    expect(cleared[0]!.rows.map((r) => r.step.step)).toEqual(['release', 'release', 'release'])
    expect(plainSentence(lienPayoffStrip(cleared).say ?? '')).toBe('3 liens are paid and still on record.')
  })

  it('says a check for exactly what pays a place’s liens off is at the bank, before anything is recorded', () => {
    const places = lienPayoffPlaces(facts({ bank: [bank(), bank({ id: 'b2', amount: 16455.51, checkNumber: '9' })] }))
    const here = places.find((p) => p.payer === 'Marisol Okafor')!
    expect(here.bank?.check.id).toBe('b1')
    expect(plainSentence(here.bank?.say ?? '')).toBe('Check 01184 for $16,455.50 is at the bank. The bank says it clears Dec 2. Nothing is recorded until then.')
    expect(here.bank?.tone).toBe('amber')
    expect(here.rows.every((r) => r.step.step === 'money')).toBe(true)
    expect(places[0]).toBe(here)
    expect(places.find((p) => p.payer === 'Calloway Homes')!.bank).toBeNull()
    const strip = lienPayoffStrip(places)
    expect(strip).toMatchObject({ atBank: 1, toRecord: 0, tone: 'plain' })
    expect(plainSentence(strip.say ?? '')).toBe('1 check for liens on record is at the bank.')
  })

  it('says the check is ready to record the day the bank clears it, and lifts the strip to amber', () => {
    const places = lienPayoffPlaces(facts({ bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-02' }))
    const here = places[0]!
    expect(here.payer).toBe('Marisol Okafor')
    expect(plainSentence(here.bank?.say ?? '')).toBe('The bank cleared check 01184 for $16,455.50 on Dec 2. It is ready to record.')
    expect(here.bank?.tone).toBe('green')
    const strip = lienPayoffStrip(places)
    expect(strip).toMatchObject({ toRecord: 1, tone: 'amber' })
    expect(plainSentence(strip.say ?? '')).toBe('1 check has cleared for liens on record. Record it.')
  })

  it('reads a check as the place’s own when it also covers the money open there with no lien, and drops an old one', () => {
    const f = facts()
    const trip = { id: 'j9', hcp_number: null, click_number: '2071', job_name: 'Okafor trip charge', job_address: '212 Larkspur Ct, Austin', customer_id: 'c1', customer_name: 'Marisol Okafor' }
    const withTrip = { ...f, otherJobs: [trip], openByJob: { ...f.openByJob, j9: 640 } }
    expect(lienPayoffPlaces({ ...withTrip, bank: [bank({ amount: 17095.5 })] })[0]!.bank?.check.amount).toBe(17095.5)
    expect(lienPayoffPlaces({ ...withTrip, bank: [bank({ amount: 640 })] }).every((p) => p.bank === null)).toBe(true)
    expect(lienPayoffPlaces({ ...f, bank: [bank({ depositedYmd: '2026-10-20' })] }).every((p) => p.bank === null)).toBe(true)
    // The bank could not read it, or sent it back: said, with nothing to record.
    expect(plainSentence(lienPayoffPlaces({ ...f, bank: [bank({ status: 'failed', failureReason: 'Insufficient funds' })] })[0]!.bank?.say ?? '')).toBe('Check 01184 for $16,455.50 came back. The bank said insufficient funds. Nothing was recorded.')
    expect(plainSentence(lienPayoffPlaces({ ...f, bank: [bank({ status: 'failed', failureReason: 'There was an issue with this transaction' })] })[0]!.bank?.say ?? '')).toBe('The bank could not read check 01184 for $16,455.50. Deposit it again.')
  })

  it('says nothing when no lien is filed', () => {
    expect(lienPayoffStrip(lienPayoffPlaces(facts({ affidavits: [] }))).say).toBeNull()
  })

  it('keeps a lien whose job did not load', () => {
    const places = lienPayoffPlaces(facts({ jobs: [] }))
    expect(places).toHaveLength(4)
    expect(places[0]!.place).toBe('A job with no address')
  })
})

describe('lienPayoffBills', () => {
  const inv = (id: string, amount: number, status = 'billed', billed_at = '2026-11-09T12:00:00Z', stripe_invoice_id: string | null = null) => ({ id, amount, status, billed_at, sequence_order: 0, stripe_invoice_id })

  it('lists the sent bills that still owe, oldest first, net of what each was paid', () => {
    const out = lienPayoffBills('j1', [inv('late', 3000, 'billed', '2026-11-10T12:00:00Z', 'in_made_up'), inv('early', 4420, 'billed', '2026-11-02T12:00:00Z'), inv('done', 900, 'paid'), inv('draft', 50, 'ready_to_bill')], [{ invoice_id: 'early', amount: 420 }], 8370)
    expect(out).toEqual([
      { invoiceId: 'early', jobId: 'j1', open: 4000, billedYmd: '2026-11-02', stripe: false },
      { invoiceId: 'late', jobId: 'j1', open: 3000, billedYmd: '2026-11-10', stripe: true },
    ])
  })

  it('drops a bill paid in full, and gives a payment with no bill picked to the oldest bill', () => {
    expect(lienPayoffBills('j1', [inv('a', 100)], [{ invoice_id: 'a', amount: 100 }], 100)).toEqual([])
    expect(lienPayoffBills('j1', [inv('a', 100, 'billed', '2026-11-01T12:00:00Z'), inv('b', 100, 'billed', '2026-11-05T12:00:00Z')], [{ invoice_id: null, amount: 100 }], 200).map((b) => b.invoiceId)).toEqual(['b'])
  })
})

describe('the funds confirmed (punch list #435, piece 4)', () => {
  const FUNDS = { by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'the funds are good' }
  const JOB: LienPayoffJob = { id: 'j1', hcp_number: null, click_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin, TX', customer_id: 'c1', customer_name: 'Marisol Okafor' }

  it('owes the release before the bank’s day once the funds are confirmed, and says whose word it rests on', () => {
    const s = step({ payments: [check()], bank: [bank()], funds: FUNDS })
    expect(s.step).toBe('release')
    expect(plainSentence(s.say)).toBe('Paid Nov 24 by check 1184. Alex Rivera confirmed the funds Nov 26. The release is owed.')
    expect(plainWordsFailures(plainSentence(s.say))).toEqual([])
    expect(s.press).toEqual({ label: 'Make the release ›', door: 'release' })
    expect(s.check?.state).toBe('at_bank')
    expect(s.paid).toEqual({ ymd: '2026-11-24', way: 'check 1184' })
  })

  it('counts a confirmation for the payment it names and for no other (finding 1007)', () => {
    const named = { ...FUNDS, paymentId: 'p1' }
    expect(step({ payments: [check({ id: 'p1' })], bank: [bank()], funds: named }).step).toBe('release')
    // The check was taken off the job and another recorded: the lien waits for the bank again.
    const again = step({ payments: [check({ id: 'p2' })], bank: [bank()], funds: named })
    expect(again.step).toBe('bank')
    expect(plainSentence(again.say)).toBe('Paid Nov 24 by check 1184.')
    // A later check on the job is the one a release rests on, and the word was not about it.
    expect(step({ payments: [check({ id: 'p1' }), check({ id: 'p2', paid_on: '2026-11-28', reference_number: '1201' })], bank: [bank()], funds: named, todayYmd: '2026-11-28' }).step).toBe('bank')
  })

  it('counts an older confirmation only for a payment dated on or before its day (finding 1007)', () => {
    expect(step({ payments: [check({ paid_on: '2026-11-26' })], bank: [bank()], funds: FUNDS, todayYmd: '2026-11-27' }).step).toBe('release')
    expect(step({ payments: [check({ paid_on: '2026-11-27' })], bank: [bank({ depositedYmd: '2026-11-27', bankDayYmd: '2026-12-04' })], funds: FUNDS, todayYmd: '2026-11-28' }).step).toBe('bank')
  })

  it('gives a row its last payment to name, and no confirmation that is not that payment’s (finding 1007)', () => {
    const facts = (paymentId: string) => ({ affidavits: [aff({ fields: { fundsConfirmed: { ...FUNDS, paymentId: 'p1' } } })], releases: [], jobs: [JOB], openByJob: { j1: 0 }, paymentsByJob: { j1: [check({ id: paymentId })] }, bank: [bank()], todayYmd: TODAY })
    const kept = lienPayoffPlaces(facts('p1'))[0]!.rows[0]!
    expect(kept.paymentId).toBe('p1')
    expect(kept.funds).toMatchObject({ paymentId: 'p1' })
    const gone = lienPayoffPlaces(facts('p2'))[0]!.rows[0]!
    expect(gone.paymentId).toBe('p2')
    expect(gone.funds).toBeNull()
    expect(gone.step.step).toBe('bank')
  })

  it('keeps the lien on the bank when the check came back, confirmation or not', () => {
    const s = step({ payments: [check()], bank: [bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })], funds: FUNDS })
    expect(s.step).toBe('bank')
    expect(s.press).toEqual({ label: 'Open the bills ›', door: 'bill' })
    expect(s.check?.state).toBe('came_back')
  })

  it('carries the last payment, the bank’s answer and the recorded day on every step', () => {
    const done = step({ payments: [check()], releases: [rel({ filed_at: '2026-12-03', fields: { releasesFilingId: 'a1' } })] })
    expect(done.recordedYmd).toBe('2026-12-03')
    expect(done.paid).toEqual({ ymd: '2026-11-24', way: 'check 1184' })
    expect(done.check?.state).toBe('no_deposit')
    const owing = step({ open: 7420 })
    expect(owing.recordedYmd).toBeNull()
    expect(owing.paid).toBeNull()
    expect(owing.check).toBeNull()
  })

  it('puts the two facts off the affidavit row on its place row', () => {
    const fields = { releaseAskedYmd: '2026-11-24', fundsConfirmed: FUNDS }
    const places = lienPayoffPlaces({ affidavits: [aff({ fields })], releases: [], jobs: [JOB], openByJob: { j1: 0 }, paymentsByJob: { j1: [check()] }, bank: [bank()], todayYmd: TODAY })
    const row = places[0]!.rows[0]!
    expect(row.askedYmd).toBe('2026-11-24')
    expect(row.funds).toEqual(FUNDS)
    expect(row.fields).toEqual(fields)
    expect(row.step.step).toBe('release')
    const bare = lienPayoffPlaces({ affidavits: [aff()], releases: [], jobs: [JOB], openByJob: { j1: 7420 }, paymentsByJob: {}, todayYmd: TODAY })[0]!.rows[0]!
    expect(bare.askedYmd).toBe('')
    expect(bare.funds).toBeNull()
    expect(bare.fields).toBeNull()
  })
})

describe('a release on a check that came back (punch list #435, piece 6)', () => {
  const back = [bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })]

  it('holds a saved release: Do not record it, with the bills’ door in place of the county’s', () => {
    const s = step({ releases: [rel()], payments: [check()], bank: back })
    expect(s.step).toBe('county')
    expect(s.moneyBack).toBe(true)
    expect(plainSentence(s.say)).toBe('The release was made Nov 24. Do not record it.')
    expect(plainSentence(s.warn ?? '')).toBe('Check 1184 came back. The bank said insufficient funds. Take the payment off the bills.')
    expect(s.warnTone).toBe('red')
    expect(s.press).toEqual({ label: 'Open the bills ›', door: 'bill' })
  })

  it('marks a recorded release: Released, money came back, and it is counsel’s', () => {
    const s = step({ releases: [rel({ filed_at: '2026-11-26', fields: { releaseInstrument: '2026-0431955' } })], payments: [check()], bank: back, todayYmd: '2026-11-27' })
    expect(s.step).toBe('done')
    expect(s.moneyBack).toBe(true)
    expect(plainSentence(s.say)).toBe('Released, money came back. The county recorded it Nov 26 as 2026-0431955.')
    expect(plainSentence(s.warn ?? '')).toBe('Check 1184 came back. The bank said insufficient funds. The county’s record stands. Ask counsel.')
    expect(s.press).toEqual({ label: 'Open the bills ›', door: 'bill' })
    expect(s.recordedYmd).toBe('2026-11-26')
  })

  it('leaves a release alone while the check is only at the bank, and once a newer payment stands', () => {
    expect(step({ releases: [rel()], payments: [check()], bank: [bank()] }).moneyBack).toBeUndefined()
    const replaced = step({ releases: [rel()], payments: [check(), check({ paid_on: '2026-11-30', payment_type: 'Wire', reference_number: null })], bank: back, todayYmd: '2026-12-01' })
    expect(replaced.moneyBack).toBeUndefined()
    expect(replaced.press).toEqual({ label: 'Record the county’s stamp ›', door: 'release' })
  })

  it('keeps a place with a recorded release on returned money at the top, and says so on the strip', () => {
    const f: LienPayoffFacts = {
      affidavits: [aff()],
      releases: [rel({ filed_at: '2026-11-26' })],
      jobs: [{ id: 'j1', hcp_number: null, click_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin, TX', customer_id: 'c1', customer_name: 'Marisol Okafor' }],
      openByJob: { j1: 0 },
      paymentsByJob: { j1: [check()] },
      bank: back,
      todayYmd: '2026-11-27',
    }
    const places = lienPayoffPlaces(f)
    expect(places[0]!.rows[0]!.step.moneyBack).toBe(true)
    const strip = lienPayoffStrip(places)
    expect(strip).toMatchObject({ moneyBack: 1, released: 1, tone: 'amber' })
    expect(plainSentence(strip.say ?? '')).toBe('1 release rests on a check that came back.')
    expect(plainWordsFailures(plainSentence(strip.say ?? ''))).toEqual([])
    expect(lienPayoffStrip(lienPayoffPlaces({ ...f, bank: [] })).moneyBack).toBe(0)
  })

  it('keeps its sentences to plain words', () => {
    for (const s of [step({ releases: [rel()], payments: [check()], bank: back }), step({ releases: [rel({ filed_at: '2026-11-26' })], payments: [check()], bank: back, todayYmd: '2026-11-27' })]) {
      for (const words of [s.say, s.warn ?? '']) expect(plainWordsFailures(plainSentence(words))).toEqual([])
    }
  })
})

describe('a release held on the mark Accounts Receivable left (punch list #435, the returned check’s mark)', () => {
  const MARK = { ymd: '2026-11-27', check: '1184', caseId: 'dep1', by: 'u1', at: '2026-11-28T15:00:00Z' }
  const marked = (over: Partial<LienPayoffRelease> = {}) => rel({ fields: { moneyCameBack: MARK }, ...over })

  it('still says Do not record once the payment is off the job and the bills owe again', () => {
    const s = step({ releases: [marked()], open: 7420, payments: [], todayYmd: '2026-11-29' })
    expect(s.step).toBe('county')
    expect(s.moneyBack).toBe(true)
    expect(s.moneyBackMarked).toBe(true)
    expect(plainSentence(s.say)).toBe('The release was made Nov 24. Do not record it.')
    expect(plainSentence(s.warn ?? '')).toBe('Check 1184 came back Nov 27. The release waits for a payment that holds.')
    expect(s.press).toEqual({ label: 'Open the bills ›', door: 'bill' })
  })

  it('still marks a recorded release, and it is counsel’s', () => {
    const s = step({ releases: [marked({ filed_at: '2026-11-26' })], open: 7420, payments: [], todayYmd: '2026-11-29' })
    expect(s.step).toBe('done')
    expect(plainSentence(s.say)).toBe('Released, money came back. The county recorded it Nov 26.')
    expect(plainSentence(s.warn ?? '')).toBe('Check 1184 came back Nov 27. The county’s record stands. Ask counsel.')
    expect(s.moneyBackMarked).toBe(true)
  })

  it('holds while the new check is at the bank, and lets go the day it clears', () => {
    const again = [check({ paid_on: '2026-12-01', reference_number: '1201' })]
    const atBank = step({ releases: [marked()], payments: again, bank: [bank({ id: 'b2', checkNumber: '1201', depositedYmd: '2026-12-01', bankDayYmd: '2026-12-08' })], todayYmd: '2026-12-02' })
    expect(atBank.moneyBack).toBe(true)
    const cleared = step({ releases: [marked()], payments: again, bank: [bank({ id: 'b2', checkNumber: '1201', status: 'sent', depositedYmd: '2026-12-01', postedYmd: '2026-12-02', bankDayYmd: '2026-12-08' })], todayYmd: '2026-12-08' })
    expect(cleared.moneyBack).toBeUndefined()
    expect(cleared.press).toEqual({ label: 'Record the county’s stamp ›', door: 'release' })
  })

  it('lets go at once on money that needs no bank, and says the bank’s own words while the payment is still on the job', () => {
    expect(step({ releases: [marked()], payments: [check({ paid_on: '2026-12-01', payment_type: 'Wire', reference_number: null })], todayYmd: '2026-12-02' }).moneyBack).toBeUndefined()
    const still = step({ releases: [marked()], payments: [check()], bank: [bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })], todayYmd: '2026-11-28' })
    expect(still.moneyBackMarked).toBeUndefined()
    expect(plainSentence(still.warn ?? '')).toBe('Check 1184 came back. The bank said insufficient funds. Take the payment off the bills.')
  })

  it('keeps its sentences to plain words', () => {
    for (const s of [step({ releases: [marked()], open: 7420, todayYmd: '2026-11-29' }), step({ releases: [marked({ filed_at: '2026-11-26' })], open: 7420, todayYmd: '2026-11-29' })]) {
      for (const words of [s.say, s.warn ?? '']) expect(plainWordsFailures(plainSentence(words))).toEqual([])
    }
  })
})
