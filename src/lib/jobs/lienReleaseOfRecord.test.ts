import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { plainSentence, val } from '../valuesInPlace'
import type { LienPayoffAffidavit, LienPayoffPayment, LienPayoffRelease } from './lienPayoff'
import type { BankCheck } from './checkCleared'
import type { ReleaseOverrideRecord } from './lienReleaseOverride'
import { releaseFactsPatch } from './lienReleaseFacts'
import { ONE_LIVE_RELEASE_INDEX, RELEASE_OF_RECORD_WORDS, canOverrideRelease, canReleaseAnyway, isOneLiveReleaseRefusal, pickReleaseTarget, releaseHasNoPayment, releaseMoneyBackWords, releaseMoneyGate, releaseNeedsBank, releasePaperBlanks, releasePaperBlanksWords, releaseRecordDrift, releaseRecordFactsPatch, releaseReprintWords, releaseCorrectable, releasePaymentDatePatch, releasePaymentDateShown, releasePaymentDay, releaseSavedPaymentDay, releasePaymentDayAsk, releasePaymentDayBeforeLien, releasePaymentDayCheck, releasePaymentDayKey, releaseRecordedSentence, releaseSaveFields, releaseSavedHold, releaseStampDayCheck, releaseStampPatch, releaseTargets, releaseWaitsOnCheck } from './lienReleaseOfRecord'

// Every job, instrument and amount here is made up.
const TODAY = '2026-11-24'
const aff = (over: Partial<LienPayoffAffidavit> = {}): LienPayoffAffidavit => ({ id: 'a1', job_id: 'j1', amount: 7420, county: 'Travis', recording_number: '2026-0412207', filed_at: '2026-11-09', ...over })
const rel = (over: Partial<LienPayoffRelease> = {}): LienPayoffRelease => ({ id: 'r1', job_id: 'j1', created_at: '2026-11-24T18:00:00Z', filed_at: null, recording_number: '2026-0412207', fields: {}, ...over })
const bank = (over: Partial<BankCheck> = {}): BankCheck => ({ id: 'b1', amount: 16455.5, status: 'pending', depositedYmd: '2026-11-24', postedYmd: null, bankDayYmd: '2026-12-02', checkNumber: '01184', failureReason: null, ...over })
const OVERRIDE: ReleaseOverrideRecord = { by: 'u1', name: 'R. Castellan', role: 'assistant', at: '2026-11-24T20:16:00Z', boxes: { noReLien: true, fundsCleared: true, chainAgrees: true }, reason: 'Counsel settled the claim.', note: 'I spoke with the leader and counsel.' }
const check = (over: Partial<LienPayoffPayment> = {}): LienPayoffPayment => ({ amount: 7420, paid_on: '2026-11-24', payment_type: 'Check', reference_number: '1184', ...over })

describe('releaseTargets and the pick', () => {
  it('gives each filed lien its own release, oldest filing first, and leaves out a draft', () => {
    const second = aff({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })
    const targets = releaseTargets([second, aff(), aff({ id: 'draft', filed_at: null })], [rel({ fields: { releasesFilingId: 'a2' }, filed_at: '2026-12-03' })])
    expect(targets.map((t) => [t.affidavit.id, t.state])).toEqual([
      ['a1', 'none'],
      ['a2', 'recorded'],
    ])
  })

  it('reads a saved release as made until the county’s day is on it', () => {
    expect(releaseTargets([aff()], [rel()])[0]!.state).toBe('made')
    expect(releaseTargets([aff()], [rel({ filed_at: '2026-12-03' })])[0]!.state).toBe('recorded')
    expect(releaseTargets([], [rel()])).toEqual([])
  })

  it('opens on the lien picked, else the first still to record, else the first', () => {
    const targets = releaseTargets([aff(), aff({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })], [rel({ filed_at: '2026-12-03' })])
    expect(pickReleaseTarget(targets, null)?.affidavit.id).toBe('a2')
    expect(pickReleaseTarget(targets, 'a1')?.affidavit.id).toBe('a1')
    expect(pickReleaseTarget(targets, 'gone')?.affidavit.id).toBe('a2')
    expect(pickReleaseTarget(releaseTargets([aff()], [rel({ filed_at: '2026-12-03' })]), null)?.affidavit.id).toBe('a1')
    expect(pickReleaseTarget([], null)).toBeNull()
  })

  it('opens on the lien the door named, and stays on the lien the tab holds (findings 808 and 813)', () => {
    const second = aff({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })
    // Both liens have a saved release: the stamp's door on the second lien's row opens the second.
    const both = releaseTargets([aff(), second], [rel({ fields: { releasesFilingId: 'a1' } }), rel({ id: 'r2', fields: { releasesFilingId: 'a2' } })])
    expect(pickReleaseTarget(both, null)?.affidavit.id).toBe('a1')
    expect(pickReleaseTarget(both, null, 'a2')?.affidavit.id).toBe('a2')
    // A lien picked on the tab wins over the door, and a door that names no lien of the job changes nothing.
    expect(pickReleaseTarget(both, 'a1', 'a2')?.affidavit.id).toBe('a1')
    expect(pickReleaseTarget(both, null, 'gone')?.affidavit.id).toBe('a1')
    // The second lien's release is recorded while the tab is on it: the tab holds it, where the rule alone goes back to the first.
    const kept = releaseTargets([aff(), second], [rel({ fields: { releasesFilingId: 'a1' } }), rel({ id: 'r2', fields: { releasesFilingId: 'a2' }, filed_at: '2026-12-03' })])
    expect(pickReleaseTarget(kept, null)?.affidavit.id).toBe('a1')
    expect(pickReleaseTarget(kept, 'a2')?.affidavit.id).toBe('a2')
  })
})

describe('releaseMoneyGate', () => {
  const gate = (over: Partial<Parameters<typeof releaseMoneyGate>[0]> = {}) => releaseMoneyGate({ open: 0, payments: [], todayYmd: TODAY, anywayReason: '', mayReleaseAnyway: true, mayOverride: true, bank: [], ...over })

  it('holds the release while the bills still owe', () => {
    const g = gate({ open: 1455.5 })
    expect(g).toMatchObject({ hold: true, tone: 'red' })
    expect(plainSentence(g.say)).toBe('$1,455.50 is still open on this job’s bills. Record the payment first.')
  })

  it('lets it go on the office’s override, and still says what is open (punch list #477)', () => {
    const g = gate({ open: 1455.5, override: OVERRIDE })
    expect(g).toMatchObject({ hold: false, tone: 'amber', why: 'open', anyway: 'boxed' })
    expect(plainSentence(g.say)).toBe('$1,455.50 is still open on this job’s bills. The release goes out anyway.')
    // A typed reason alone lifts nothing with money open: the boxes are the condition, for the three roles too.
    expect(gate({ open: 1455.5, anywayReason: ' settled for less ' })).toMatchObject({ hold: true, anyway: 'boxed' })
  })

  it('is green for money that needs no bank', () => {
    expect(gate({ payments: [check({ payment_type: 'Cash', reference_number: null })] })).toMatchObject({ hold: false, tone: 'green', why: null })
    expect(plainSentence(gate({ payments: [check({ payment_type: 'Cash', reference_number: null })] }).say)).toBe('Paid Nov 24 by cash.')
  })

  it('holds a job with nothing open and no payment, and gives it to the office’s override (punch list #477, finding 810)', () => {
    const g = gate()
    expect(g).toMatchObject({ hold: true, tone: 'red', why: 'open', anyway: 'boxed', who: 'The office can release it with no payment recorded.' })
    expect(plainSentence(g.say)).toBe('No payment is recorded on this job. Record the payment first.')
    expect(plainSentence(g.pressWhy ?? '')).toBe('Print, download and save open once the payment is recorded.')
    // Someone outside the office is told whose it is, and a typed reason alone lifts nothing.
    expect(gate({ mayOverride: false })).toMatchObject({ hold: true, anyway: 'not_yours' })
    expect(gate({ anywayReason: 'the owner paid cash' })).toMatchObject({ hold: true, anyway: 'boxed' })
    // The boxed prompt's record lifts it, and the save keeps the record under the reason, as with money open.
    const over = gate({ override: OVERRIDE })
    expect(over).toMatchObject({ hold: false, tone: 'amber', why: 'open', anyway: 'boxed' })
    expect(plainSentence(over.say)).toBe('No payment is recorded on this job. The release goes out anyway.')
    expect(gate({ override: OVERRIDE, mayOverride: false })).toMatchObject({ hold: true, anyway: 'not_yours' })
    expect(releaseSaveFields({}, 'a1', '', over.why, null, OVERRIDE)).toEqual({ releasesFilingId: 'a1', releasedUnpaidReason: OVERRIDE.reason, releaseOverride: OVERRIDE })
    for (const words of [g.say, over.say, g.who ?? '']) expect(plainWordsFailures(plainSentence(words))).toEqual([])
  })

  it('says for the Lien window’s head when a job keeps no payment (finding 810)', () => {
    expect(releaseHasNoPayment(0, [])).toBe(true)
    expect(releaseHasNoPayment(0, [check({ paid_on: null })])).toBe(true)
    expect(releaseHasNoPayment(0, [check()])).toBe(false)
    // Money still open is the other hold: the head reads unpaid.
    expect(releaseHasNoPayment(7420, [])).toBe(false)
  })

  it('holds the release while the bank has not cleared the check', () => {
    const atBank = gate({ payments: [check()], bank: [bank()] })
    expect(atBank).toMatchObject({ hold: true, tone: 'amber', why: 'check' })
    expect(plainSentence(atBank.say)).toBe('Paid Nov 24 by check 1184. Check 1184 is at the bank. The bank says it clears Dec 2. The release waits until then.')
    // Posted is not cleared.
    const posted = gate({ payments: [check()], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-01' })
    expect(posted.hold).toBe(true)
    expect(plainSentence(posted.say)).toBe('Paid Nov 24 by check 1184. The bank posted check 1184 on Nov 25. It can still come back until Dec 2. The release waits until then.')
    const back = gate({ payments: [check()], bank: [bank({ status: 'failed', failureReason: 'Insufficient funds' })] })
    expect(back).toMatchObject({ hold: true, tone: 'red', why: 'check' })
  })

  it('names a check applied from the bank’s row by the number the bank read, never by the bank’s id', () => {
    // The money verbs write the bank's id for the transaction as the payment's reference, and link the deposit.
    const applied = check({ payment_type: 'checkDeposit', reference_number: '0a1b2c3d-1111-11f1-8aaa-0123456789ab', mercury_transaction_id: 'b1' })
    const posted = gate({ payments: [applied], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-01', mayReleaseAnyway: false })
    expect(posted).toMatchObject({ hold: true, why: 'check', anyway: 'not_yours' })
    expect(plainSentence(posted.say)).toBe('Paid Nov 24 by check 01184. The bank posted check 01184 on Nov 25. It can still come back until Dec 2. The release waits until then.')
    // The bank read no number off the check: the check is named with no number.
    const bare = gate({ payments: [applied], bank: [bank({ status: 'sent', postedYmd: '2026-11-25', checkNumber: '' })], todayYmd: '2026-12-01' })
    expect(plainSentence(bare.say)).toBe('Paid Nov 24 by check. The bank posted the check on Nov 25. It can still come back until Dec 2. The release waits until then.')
    // While the bank is being asked, and when its read failed.
    expect(plainSentence(gate({ payments: [applied], bank: undefined }).say)).toBe(`Paid Nov 24 by check. ${RELEASE_OF_RECORD_WORDS.asking}`)
    expect(plainSentence(gate({ payments: [applied], bank: null }).say)).toBe(`Paid Nov 24 by check. ${RELEASE_OF_RECORD_WORDS.bankUnread}`)
    // The day it clears.
    expect(plainSentence(gate({ payments: [applied], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-02' }).say)).toBe('Paid Nov 24 by check 01184.')
    // A check the bank sent back, on a saved release.
    const back = releaseMoneyBackWords({ recorded: false, payments: [applied], bank: [bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })], todayYmd: '2026-12-01' })
    expect(plainSentence(back ?? '')).toBe('Do not record this release. Check 01184 came back. The bank said insufficient funds.')
    for (const say of [posted.say, bare.say, back ?? '']) expect(say).not.toContain('0a1b2c3d')
  })

  it('says under the dead presses when they open, for each thing that holds them (v2.9092)', () => {
    const why = (g: ReturnType<typeof gate>) => (g.pressWhy == null ? null : plainSentence(g.pressWhy))
    // Money still open.
    expect(why(gate({ open: 7420 }))).toBe('Print, download and save open once the payment is recorded.')
    // A check at the bank with the bank's day, and one posted.
    const atBank = gate({ payments: [check()], bank: [bank()] })
    expect(why(atBank)).toBe('Print, download and save open Dec 2, once the check clears.')
    expect(atBank.waitsUntilYmd).toBe('2026-12-02')
    expect(why(gate({ payments: [check()], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-01' }))).toBe('Print, download and save open Dec 2, once the check clears.')
    // No deposit to be found: no clock runs, so no day is named (punch list #477).
    expect(why(gate({ payments: [check()], bank: [] }))).toBe('Print, download and save open once the bank shows the check and its seven days pass.')
    // The bank named no day, sent it back, or could not read it.
    // The bank named no day: the seven days from the deposit name one (punch list #477). Once they pass, only the bank is waited for.
    expect(why(gate({ payments: [check()], bank: [bank({ bankDayYmd: null })] }))).toBe('Print, download and save open Dec 1, once the check clears.')
    expect(why(gate({ payments: [check()], bank: [bank({ bankDayYmd: null })], todayYmd: '2026-12-03' }))).toBe('Print, download and save open once the bank posts the check and it clears.')
    const back = gate({ payments: [check()], bank: [bank({ status: 'failed', failureReason: 'Insufficient funds' })] })
    expect(why(back)).toBe('Print, download and save open once a payment holds.')
    expect(back.waitsUntilYmd).toBeNull()
    // While the bank is asked, and when its read failed.
    expect(why(gate({ payments: [check()], bank: undefined }))).toBe('Print, download and save open once the bank answers.')
    expect(why(gate({ payments: [check()], bank: null }))).toBe('Print, download and save open once the bank’s record can be read.')
    // Nothing holds it: no sentence.
    expect(why(gate({ payments: [check({ payment_type: 'Cash', reference_number: null })] }))).toBeNull()
    expect(why(gate({ payments: [check()], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-02' }))).toBeNull()
    for (const g of [gate({ open: 7420 }), atBank, back]) expect(plainWordsFailures(plainSentence(g.pressWhy ?? ''))).toEqual([])
  })

  it('tells the Lien window’s head whether the release waits on a check, by the tab’s own rule (v2.9092)', () => {
    const facts = { open: 0, payments: [check()], todayYmd: TODAY }
    expect(releaseWaitsOnCheck({ ...facts, bank: [bank()] })).toEqual({ ymd: '2026-12-02' })
    // While the bank is asked there is no day yet, and the head still does not say to file it.
    expect(releaseWaitsOnCheck({ ...facts, bank: undefined })).toEqual({ ymd: null })
    // Cleared, cash, money still open, or the funds confirmed: nothing waits on a check.
    expect(releaseWaitsOnCheck({ ...facts, todayYmd: '2026-12-02', bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })] })).toBeNull()
    expect(releaseWaitsOnCheck({ ...facts, payments: [check({ payment_type: 'Cash', reference_number: null })], bank: [] })).toBeNull()
    expect(releaseWaitsOnCheck({ ...facts, open: 7420, bank: [bank()] })).toBeNull()
    expect(releaseWaitsOnCheck({ ...facts, bank: [bank()], funds: { by: 'u1', name: 'Sam', at: '2026-11-24T18:00:00Z', note: '' } })).toBeNull()
  })

  it('is green the day the bank clears the check', () => {
    const cleared = gate({ payments: [check()], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-02' })
    expect(cleared).toMatchObject({ hold: false, tone: 'green', why: null })
    expect(plainSentence(cleared.say)).toBe('Paid Nov 24 by check 1184.')
  })

  it('never clears a check by the calendar when the bank shows no deposit (punch list #477)', () => {
    const waiting = gate({ payments: [check()] })
    expect(waiting).toMatchObject({ hold: true, tone: 'amber', why: 'check', waitsUntilYmd: null })
    expect(plainSentence(waiting.say)).toBe('Paid Nov 24 by check 1184. The bank shows no deposit of check 1184. Its seven days start when the bank shows it. The release waits for the bank.')
    // Seven days on, and a month on, it still holds: a check in a drawer starts no clock.
    expect(gate({ payments: [check()], todayYmd: '2026-12-01' })).toMatchObject({ hold: true, why: 'check' })
    expect(gate({ payments: [check()], todayYmd: '2026-12-24' })).toMatchObject({ hold: true, why: 'check' })
    // The ways out: a leader's, a controller's or a dev's typed reason, or their word that the bank confirmed the funds.
    expect(gate({ payments: [check()], anywayReason: 'a cashier’s check' })).toMatchObject({ hold: false, anyway: 'offered' })
    expect(gate({ payments: [check()], funds: { by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'the funds are good' } })).toMatchObject({ hold: false, tone: 'green' })
    // A check older than the sixty days the bank is read back is past asking, and reads as it always did.
    expect(gate({ payments: [check({ paid_on: '2026-08-01' })], bank: undefined })).toMatchObject({ hold: false, tone: 'green' })
  })

  it('lets a release go before the check clears with a typed reason, and says so', () => {
    const g = gate({ payments: [check()], bank: [bank()], anywayReason: 'a cashier’s check' })
    expect(g).toMatchObject({ hold: false, tone: 'amber', why: 'check' })
    expect(plainSentence(g.say)).toBe('Paid Nov 24 by check 1184. Check 1184 is at the bank. The bank says it clears Dec 2. The release goes out anyway.')
  })

  it('only a leader, a controller or a dev lets it go before the check clears (punch list #437, call 4)', () => {
    // Anyone else: the typed reason lifts nothing, the tab says who can, and the words about the check are the same.
    const typed = gate({ payments: [check()], bank: [bank()], anywayReason: 'a cashier’s check', mayReleaseAnyway: false })
    expect(typed).toMatchObject({ hold: true, tone: 'amber', why: 'check', anyway: 'not_yours' })
    expect(plainSentence(typed.say)).toBe('Paid Nov 24 by check 1184. Check 1184 is at the bank. The bank says it clears Dec 2. The release waits until then.')
    expect(gate({ payments: [check()], bank: [bank()], mayReleaseAnyway: false })).toMatchObject({ hold: true, anyway: 'not_yours' })
    // While the bank is being asked, and when its record could not be read, the same holds.
    expect(gate({ payments: [check()], bank: undefined, anywayReason: 'x', mayReleaseAnyway: false })).toMatchObject({ hold: true, anyway: 'not_yours' })
    expect(gate({ payments: [check()], bank: null, anywayReason: 'x', mayReleaseAnyway: false })).toMatchObject({ hold: true, anyway: 'not_yours' })
    // One of the three: the press is offered, and the reason lifts the hold.
    expect(gate({ payments: [check()], bank: [bank()] })).toMatchObject({ hold: true, anyway: 'offered' })
    expect(gate({ payments: [check()], bank: [bank()], anywayReason: 'a cashier’s check' })).toMatchObject({ hold: false, anyway: 'offered' })
  })

  it('the office lets it go with money still open, behind the three boxes (punch list #477, the owner’s words of 2026-12-02)', () => {
    // Outside the office: an override lifts nothing, and the tab says who can.
    const outside = gate({ open: 1455.5, override: OVERRIDE, mayReleaseAnyway: false, mayOverride: false })
    expect(outside).toMatchObject({ hold: true, tone: 'red', why: 'open', anyway: 'not_yours', who: RELEASE_OF_RECORD_WORDS.anywayOpenWho })
    expect(plainSentence(outside.say)).toBe('$1,455.50 is still open on this job’s bills. Record the payment first.')
    // The office, the assistant included: the press opens the prompt, and what the prompt kept lifts the hold.
    expect(gate({ open: 1455.5, mayReleaseAnyway: false })).toMatchObject({ hold: true, why: 'open', anyway: 'boxed' })
    expect(gate({ open: 1455.5, mayReleaseAnyway: false, override: OVERRIDE })).toMatchObject({ hold: false, why: 'open', anyway: 'boxed' })
    // Money that reads paid by a transfer or cash, with more still open: the same prompt.
    expect(gate({ open: 600, payments: [check({ payment_type: 'ACH', reference_number: null })], mayReleaseAnyway: false })).toMatchObject({ hold: true, anyway: 'boxed' })
  })

  it('offers no boxes while the job’s last check has not cleared (sheet 2, call 2)', () => {
    // The second box says the money cleared, and nobody can tick it honestly. The assistant gets no press.
    const office = gate({ open: 600, payments: [check()], bank: [bank()], mayReleaseAnyway: false, override: OVERRIDE })
    expect(office).toMatchObject({ hold: true, tone: 'red', why: 'open', anyway: 'not_yours', who: RELEASE_OF_RECORD_WORDS.anywayCheckWho })
    expect(plainSentence(office.say)).toBe('$600.00 is still open on this job’s bills. Its last check has not cleared at the bank. Record the payment first.')
    // The three keep their typed reason, as on any check that has not cleared.
    expect(gate({ open: 600, payments: [check()], bank: [bank()] })).toMatchObject({ hold: true, anyway: 'offered' })
    const typed = gate({ open: 600, payments: [check()], bank: [bank()], anywayReason: 'a cashier’s check' })
    expect(typed).toMatchObject({ hold: false, tone: 'amber', why: 'open', anyway: 'offered' })
    expect(plainSentence(typed.say)).toBe('$600.00 is still open on this job’s bills. Its last check has not cleared at the bank. The release goes out anyway.')
    // While the bank is being asked, and when its record could not be read, the check counts as not cleared.
    expect(gate({ open: 600, payments: [check()], bank: undefined, mayReleaseAnyway: false })).toMatchObject({ hold: true, anyway: 'not_yours' })
    expect(gate({ open: 600, payments: [check()], bank: null, mayReleaseAnyway: false })).toMatchObject({ hold: true, anyway: 'not_yours' })
    // Once the bank clears it, or the funds are confirmed, the boxes are offered again.
    expect(gate({ open: 600, payments: [check()], bank: [bank({ status: 'sent', postedYmd: '2026-11-25' })], todayYmd: '2026-12-02', mayReleaseAnyway: false })).toMatchObject({ hold: true, anyway: 'boxed' })
    expect(gate({ open: 600, payments: [check()], bank: [bank()], funds: { by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'the funds are good' }, mayReleaseAnyway: false })).toMatchObject({ hold: true, anyway: 'boxed' })
  })

  it('offers nobody a press when nothing holds the release', () => {
    // Nothing holds a release on cleared money, cash or confirmed funds, so there is no press to offer anyone.
    expect(gate({ payments: [check({ payment_type: 'Cash', reference_number: null })], mayReleaseAnyway: false })).toMatchObject({ hold: false, anyway: null })
    expect(gate({ payments: [check()], bank: [bank()], funds: { by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'the funds are good' }, mayReleaseAnyway: false })).toMatchObject({ hold: false, anyway: null })
  })

  it('keeps the typed reason with the three, and gives the override to the office', () => {
    for (const role of ['dev', 'master_technician', 'controller']) expect(canReleaseAnyway(role), role).toBe(true)
    for (const role of ['assistant', 'estimator', 'primary', null, undefined]) expect(canReleaseAnyway(role), String(role)).toBe(false)
    for (const role of ['dev', 'master_technician', 'controller', 'assistant']) expect(canOverrideRelease(role), role).toBe(true)
    for (const role of ['estimator', 'primary', 'superintendent', 'subcontractor', 'helpers', null, undefined]) expect(canOverrideRelease(role), String(role)).toBe(false)
  })

  it('holds while the bank is being asked, and when the bank could not be read', () => {
    const asking = gate({ payments: [check()], bank: undefined })
    expect(asking).toMatchObject({ hold: true, tone: 'amber', why: 'check' })
    expect(plainSentence(asking.say)).toBe('Paid Nov 24 by check 1184. Asking the bank about it.')
    const unread = gate({ payments: [check()], bank: null })
    expect(unread.hold).toBe(true)
    expect(plainSentence(unread.say)).toBe('Paid Nov 24 by check 1184. The bank’s record could not be read. Open this tab again.')
    // Money that needs no bank, or an old check: the bank is not asked. With bills still open it is asked too (#477).
    expect(gate({ payments: [check({ payment_type: 'Cash' })], bank: undefined }).hold).toBe(false)
    expect(gate({ payments: [check({ paid_on: '2026-08-01' })], bank: undefined }).hold).toBe(false)
    expect(releaseNeedsBank(0, [check()], TODAY)).toBe(true)
    expect(releaseNeedsBank(0, [check({ payment_type: 'Cash' })], TODAY)).toBe(false)
    expect(releaseNeedsBank(0, [check({ paid_on: '2026-08-01' })], TODAY)).toBe(false)
    expect(releaseNeedsBank(300, [check()], TODAY)).toBe(true)
    expect(releaseNeedsBank(300, [check({ payment_type: 'Cash' })], TODAY)).toBe(false)
    expect(releaseNeedsBank(0, [], TODAY)).toBe(false)
  })

  it('keeps every sentence to plain words', () => {
    for (const g of [gate({ open: 9 }), gate({ open: 9, anywayReason: 'x' }), gate({ payments: [check()] }), gate({ payments: [check()], bank: [bank()] }), gate({ payments: [check()], bank: [bank()], anywayReason: 'x' }), gate({ payments: [check()], bank: undefined }), gate({ payments: [check()], bank: null }), gate()]) expect(plainWordsFailures(plainSentence(g.say))).toEqual([])
    expect(plainWordsFailures(RELEASE_OF_RECORD_WORDS.saved)).toEqual([])
    expect(plainWordsFailures(RELEASE_OF_RECORD_WORDS.anywayCheckWho)).toEqual([])
    expect(plainWordsFailures(RELEASE_OF_RECORD_WORDS.anywayOpenWho)).toEqual([])
  })
})

describe('the paper’s date, its saved fields and the county’s stamp', () => {
  it('starts the payment date on the last payment, or today', () => {
    expect(releasePaymentDay([check({ paid_on: '2026-11-20' }), check({ paid_on: '2026-11-22' })], TODAY)).toBe('2026-11-22')
    expect(releasePaymentDay([], TODAY)).toBe(TODAY)
  })

  it('saves the affidavit the release names, and the reason only when one was typed', () => {
    expect(releaseSaveFields({ county: 'Travis' }, 'a1', '')).toEqual({ county: 'Travis', releasesFilingId: 'a1' })
    expect(releaseSaveFields({ county: 'Travis' }, 'a1', ' settled ')).toEqual({ county: 'Travis', releasesFilingId: 'a1', releasedUnpaidReason: 'settled' })
    // Released before the check cleared: the reason is kept under its own name.
    expect(releaseSaveFields({}, 'a1', ' a cashier’s check ', 'check')).toEqual({ releasesFilingId: 'a1', releasedBeforeClearedReason: 'a cashier’s check' })
    expect(releaseSaveFields({}, 'a1', 'stale', null)).toEqual({ releasesFilingId: 'a1' })
  })

  it('saves the office’s override whole, with its reason under the name the database reads (punch list #477)', () => {
    expect(releaseSaveFields({ county: 'Travis' }, 'a1', '', 'open', null, OVERRIDE)).toEqual({ county: 'Travis', releasesFilingId: 'a1', releasedUnpaidReason: OVERRIDE.reason, releaseOverride: OVERRIDE })
    // The override's own reason wins over a stale typed one, and it is kept only when money was open.
    expect(releaseSaveFields({}, 'a1', 'stale', 'open', null, OVERRIDE).releasedUnpaidReason).toBe(OVERRIDE.reason)
    expect(releaseSaveFields({}, 'a1', '', null, null, OVERRIDE)).toEqual({ releasesFilingId: 'a1' })
    expect(releaseSaveFields({}, 'a1', 'a cashier’s check', 'check', null, OVERRIDE)).toEqual({ releasesFilingId: 'a1', releasedBeforeClearedReason: 'a cashier’s check' })
  })

  it('patches the day and the instrument apart, and keeps the paper’s other fields', () => {
    const saved = rel({ fields: { releasesFilingId: 'a1', paymentDate: '2026-11-24' } })
    expect(releaseStampPatch(saved, { day: '2026-12-03' })).toEqual({ filed_at: '2026-12-03' })
    expect(releaseStampPatch(saved, { instrument: ' 2026-0431955 ' })).toEqual({ fields: { releasesFilingId: 'a1', paymentDate: '2026-11-24', releaseInstrument: '2026-0431955' } })
    expect(releaseStampPatch(rel({ fields: { releaseInstrument: 'x', paymentDate: 'p' } }), { instrument: '', day: '' })).toEqual({ filed_at: null, fields: { paymentDate: 'p' } })
    expect(releaseStampPatch(rel({ fields: null }), { instrument: '7' })).toEqual({ fields: { releaseInstrument: '7' } })
  })

  it('refuses a recorded day still to come, or before the lien was filed', () => {
    expect(releaseStampDayCheck('2026-11-25', '2026-11-09', TODAY)).toBe(RELEASE_OF_RECORD_WORDS.futureDay)
    expect(releaseStampDayCheck('2026-11-08', '2026-11-09', TODAY)).toBe(RELEASE_OF_RECORD_WORDS.beforeLien)
    expect(releaseStampDayCheck('2026-11-24', '2026-11-09', TODAY)).toBeNull()
    expect(releaseStampDayCheck('', '2026-11-09', TODAY)).toBeNull()
  })

  it('says a recorded release in one line', () => {
    expect(releaseRecordedSentence(rel())).toBeNull()
    expect(plainSentence(releaseRecordedSentence(rel({ filed_at: '2026-12-03' })) ?? '')).toBe('Released. The county recorded it Dec 3.')
    expect(plainSentence(releaseRecordedSentence(rel({ filed_at: '2026-12-03', fields: { releaseInstrument: '2026-0431955' } })) ?? '')).toBe('Released. The county recorded it Dec 3 as 2026-0431955.')
  })
})

describe('the funds confirmed (punch list #435, piece 4)', () => {
  const FUNDS = { by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'the funds are good' }

  it('lets the release go before the bank’s day on a confirmation, and says whose word it rests on', () => {
    const g = releaseMoneyGate({ open: 0, payments: [check()], todayYmd: TODAY, anywayReason: '', mayReleaseAnyway: true, bank: [bank()], funds: FUNDS })
    expect(g.hold).toBe(false)
    expect(g.tone).toBe('green')
    expect(g.why).toBeNull()
    expect(plainSentence(g.say)).toBe('Paid Nov 24 by check 1184. Alex Rivera confirmed the funds Nov 26.')
    expect(plainWordsFailures(plainSentence(g.say))).toEqual([])
  })

  it('holds again once the payment the confirmation names is not the job’s last (finding 1007)', () => {
    const named = { ...FUNDS, paymentId: 'p1' }
    const base = { open: 0, todayYmd: TODAY, anywayReason: '', mayReleaseAnyway: false, bank: [bank()] }
    expect(releaseMoneyGate({ ...base, payments: [check({ id: 'p1' })], funds: named }).hold).toBe(false)
    const again = releaseMoneyGate({ ...base, payments: [check({ id: 'p2' })], funds: named })
    expect(again).toMatchObject({ hold: true, why: 'check' })
    expect(plainSentence(again.say)).not.toContain('confirmed the funds')
    // The head reads the same rule.
    expect(releaseWaitsOnCheck({ open: 0, payments: [check({ id: 'p2' })], todayYmd: TODAY, bank: [bank()], funds: named })).not.toBeNull()
    // An older confirmation, which names none, does not reach a check dated after its day.
    expect(releaseMoneyGate({ ...base, todayYmd: '2026-11-28', payments: [check({ paid_on: '2026-11-27' })], bank: [bank({ depositedYmd: '2026-11-27', bankDayYmd: '2026-12-04' })], funds: FUNDS }).hold).toBe(true)
  })

  it('carries the payment a confirmation names onto the release it lets go (finding 1007)', () => {
    expect(releaseSaveFields({}, 'a1', '', null, { ...FUNDS, paymentId: 'p1' }).releasedOnConfirmedFunds).toEqual({ ...FUNDS, paymentId: 'p1' })
    expect(releaseSaveFields({}, 'a1', '', null, FUNDS).releasedOnConfirmedFunds).toEqual(FUNDS)
  })

  it('still holds on a check that came back, and while the bank is being asked', () => {
    expect(releaseMoneyGate({ open: 0, payments: [check()], todayYmd: TODAY, anywayReason: '', mayReleaseAnyway: true, bank: [bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })], funds: FUNDS }).hold).toBe(true)
    expect(releaseMoneyGate({ open: 0, payments: [check()], todayYmd: TODAY, anywayReason: '', mayReleaseAnyway: true, bank: undefined, funds: FUNDS }).hold).toBe(true)
    expect(releaseMoneyGate({ open: 1455.5, payments: [check()], todayYmd: TODAY, anywayReason: '', mayReleaseAnyway: true, bank: [bank()], funds: FUNDS }).hold).toBe(true)
  })

  it('saves the confirmation on the release, and nothing when there is none', () => {
    expect(releaseSaveFields({ paymentDate: '2026-11-24' }, 'a1', '', null, FUNDS)).toEqual({ paymentDate: '2026-11-24', releasesFilingId: 'a1', releasedOnConfirmedFunds: FUNDS })
    expect(releaseSaveFields({}, 'a1', '', null, null)).toEqual({ releasesFilingId: 'a1' })
  })
})

describe('a saved release on a check that came back (punch list #435, piece 6)', () => {
  const back = [bank({ status: 'failed', postedYmd: '2026-11-25', failureReason: 'Insufficient funds' })]

  it('says not to record it while the county has not, and that the record stands once it has', () => {
    expect(plainSentence(releaseMoneyBackWords({ recorded: false, payments: [check()], bank: back, todayYmd: TODAY }) ?? '')).toBe('Do not record this release. Check 1184 came back. The bank said insufficient funds.')
    expect(plainSentence(releaseMoneyBackWords({ recorded: true, payments: [check()], bank: back, todayYmd: TODAY }) ?? '')).toBe('Check 1184 came back. The bank said insufficient funds. The county’s record stands. Ask counsel.')
  })

  it('says nothing while the money stands, with no payment, and while the bank is unread', () => {
    expect(releaseMoneyBackWords({ recorded: false, payments: [check()], bank: [bank()], todayYmd: TODAY })).toBeNull()
    expect(releaseMoneyBackWords({ recorded: false, payments: [check({ payment_type: 'Cash', reference_number: null })], bank: back, todayYmd: TODAY })).toBeNull()
    expect(releaseMoneyBackWords({ recorded: false, payments: [], bank: back, todayYmd: TODAY })).toBeNull()
    expect(releaseMoneyBackWords({ recorded: false, payments: [check()], bank: undefined, todayYmd: TODAY })).toBeNull()
    expect(releaseMoneyBackWords({ recorded: false, payments: [check()], bank: null, todayYmd: TODAY })).toBeNull()
  })
})

describe('a saved release held on the case’s mark (punch list #435, the returned check’s mark)', () => {
  const MARK = { ymd: '2026-11-27', check: '1184', caseId: 'dep1', by: 'u1', at: '2026-11-28T15:00:00Z' }

  it('speaks once the payment is off the job, and lets go on a payment that holds', () => {
    expect(plainSentence(releaseMoneyBackWords({ recorded: false, payments: [], bank: [], todayYmd: '2026-11-29', mark: MARK, open: 7420 }) ?? '')).toBe('Do not record this release. Check 1184 came back Nov 27.')
    expect(plainSentence(releaseMoneyBackWords({ recorded: true, payments: [], bank: undefined, todayYmd: '2026-11-29', mark: MARK, open: 7420 }) ?? '')).toBe('Check 1184 came back Nov 27. The county’s record stands. Ask counsel.')
    expect(releaseMoneyBackWords({ recorded: false, payments: [check({ paid_on: '2026-12-01', payment_type: 'Wire', reference_number: null })], bank: [], todayYmd: '2026-12-02', mark: MARK, open: 0 })).toBeNull()
    expect(releaseMoneyBackWords({ recorded: false, payments: [], bank: [], todayYmd: '2026-11-29', mark: null, open: 7420 })).toBeNull()
  })
})

describe('the payment date follows the job, and a day before the lien is asked about once (v2.9216)', () => {
  // Every day here is made up.
  const pay = (paid_on: string) => ({ id: paid_on, job_id: 'j1', invoice_id: null, amount: 100, paid_on, payment_type: 'Cash', reference_number: null }) as never
  it('shows the last payment’s own day as the job stands now, until a person types one', () => {
    expect(releasePaymentDateShown(null, [], '2026-11-24')).toBe('2026-11-24')
    expect(releasePaymentDateShown(null, [pay('2026-11-20')], '2026-11-24')).toBe('2026-11-20')
    expect(releasePaymentDateShown(null, [pay('2026-11-20'), pay('2026-11-22')], '2026-11-24')).toBe('2026-11-22')
    expect(releasePaymentDateShown('2026-11-18', [pay('2026-11-22')], '2026-11-24')).toBe('2026-11-18')
    // A cleared field is a typed answer too: the check holds it, and the payment's day does not come back by itself.
    expect(releasePaymentDateShown('', [pay('2026-11-22')], '2026-11-24')).toBe('')
  })
  it('asks about a day before the lien was filed, and asks nothing once it is kept', () => {
    expect(releasePaymentDayAsk('2026-11-05', '2026-11-09', false)).toBe(`This date is before the lien was filed, ${val('day', 'Nov 9')}. Keep it if it is right.`)
    expect(releasePaymentDayAsk('2026-11-05', '2026-11-09', true)).toBeNull()
    expect(releasePaymentDayBeforeLien('2026-11-05', '2026-11-09T00:00:00Z')).toBe(true)
  })
  it('asks nothing on the filed day or after it, on a date the check refuses, or with no filed day', () => {
    expect(releasePaymentDayAsk('2026-11-09', '2026-11-09', false)).toBeNull()
    expect(releasePaymentDayAsk('2026-11-20', '2026-11-09', false)).toBeNull()
    expect(releasePaymentDayAsk('', '2026-11-09', false)).toBeNull()
    expect(releasePaymentDayAsk('2026-11-05', null, false)).toBeNull()
    expect(releasePaymentDayBeforeLien('2026-11-20', '2026-11-09')).toBe(false)
  })
  it('keeps an answer for one lien and one day', () => {
    expect(releasePaymentDayKey('a1', '2026-11-05')).toBe('a1:2026-11-05')
    expect(releasePaymentDayKey('a1', '2026-11-05')).not.toBe(releasePaymentDayKey('a2', '2026-11-05'))
  })
})

describe('a saved release is corrected in place until the county records it (v2.9219)', () => {
  it('is open to a correction with no county day, and closed once it has one or is voided', () => {
    expect(releaseCorrectable({ filed_at: null })).toBe(true)
    expect(releaseCorrectable({ filed_at: '2026-11-24' })).toBe(false)
    expect(releaseCorrectable({ filed_at: null, voided_at: '2026-11-25T10:00:00Z' })).toBe(false)
  })
  it('reads the saved payment day, and patches it alone', () => {
    const fields = { releasesFilingId: 'a1', paymentDate: '2026-11-20', releaseInstrument: '2026-0431955' }
    expect(releaseSavedPaymentDay(fields)).toBe('2026-11-20')
    expect(releaseSavedPaymentDay(null)).toBe('')
    expect(releasePaymentDatePatch(fields, ' 2026-11-19 ')).toEqual({ releasesFilingId: 'a1', paymentDate: '2026-11-19', releaseInstrument: '2026-0431955' })
    expect(fields.paymentDate).toBe('2026-11-20')
    expect(releasePaymentDatePatch(null, '2026-11-19')).toEqual({ paymentDate: '2026-11-19' })
  })
})

describe('releaseSavedHold: a saved release reads the hold Payoffs and the run keep (v2.9222)', () => {
  const fields = { releasesFilingId: 'a1', paymentDate: '2026-11-20' }
  it('holds while the bills owe again, and says how much', () => {
    expect(releaseSavedHold({ recorded: false, open: 1200, fields, cameBack: false })).toEqual({ kind: 'short', why: `Held. ${val('money', '$1,200.00')} is open on this job’s bills again. Record the payment first.` })
  })
  it('holds on a check that came back, before the money is read', () => {
    expect(releaseSavedHold({ recorded: false, open: 0, fields, cameBack: true })).toEqual({ kind: 'came_back', why: 'Held. The check behind it came back.' })
    expect(releaseSavedHold({ recorded: false, open: 1200, fields, cameBack: true })?.kind).toBe('came_back')
  })
  it('does not hold a paid release, one let go with money open on a reason, or one the county recorded', () => {
    expect(releaseSavedHold({ recorded: false, open: 0, fields, cameBack: false })).toBeNull()
    expect(releaseSavedHold({ recorded: false, open: 1200, fields: { ...fields, releasedUnpaidReason: 'settled for less' }, cameBack: false })).toBeNull()
    expect(releaseSavedHold({ recorded: true, open: 1200, fields, cameBack: true })).toBeNull()
  })
})

describe('releasePaymentDayCheck (v2.9179)', () => {
  it('lets a day up to today go on the paper', () => {
    expect(releasePaymentDayCheck('2026-11-20', '2026-11-24')).toBeNull()
    expect(releasePaymentDayCheck('2026-11-24', '2026-11-24')).toBeNull()
  })

  it('holds a cleared date, which printed as a dash, and a day still to come', () => {
    expect(releasePaymentDayCheck('', '2026-11-24')).toBe(RELEASE_OF_RECORD_WORDS.payDayMissing)
    expect(releasePaymentDayCheck('  ', '2026-11-24')).toBe(RELEASE_OF_RECORD_WORDS.payDayMissing)
    expect(releasePaymentDayCheck('2026-11-25', '2026-11-24')).toBe(RELEASE_OF_RECORD_WORDS.payDayFuture)
  })
})

describe('the facts a release would print as blank lines are named before the save (finding 825, v2.9234)', () => {
  const full = { county: 'Travis', ownerName: 'Marisol Okafor', legalDescription: 'LOT 1 BLK 2 LARKSPUR SUBD', propertyAddress: '212 Larkspur Court, Austin, TX' }

  it('names nothing when the paper has every fact', () => {
    expect(releasePaperBlanks(full)).toEqual([])
    expect(releasePaperBlanksWords([])).toBeNull()
  })

  it('names each blank in the paper’s order, and spaces alone are a blank', () => {
    expect(releasePaperBlanks({ ...full, ownerName: '  ', legalDescription: '' })).toEqual(['owner', 'legal'])
    expect(releasePaperBlanks({ county: '', ownerName: '', legalDescription: '', propertyAddress: '' })).toEqual(['county', 'owner', 'legal', 'address'])
  })

  it('says which lines are blank and where a property fact is fixed', () => {
    expect(releasePaperBlanksWords(['owner', 'legal'])).toBe('The paper has a blank line for the owner of record and the legal description. Property facts are fixed in the customer’s address book. Fix them before you print, or the release prints with the lines blank.')
    expect(releasePaperBlanksWords(['legal'])).toBe('The paper has a blank line for the legal description. Property facts are fixed in the customer’s address book. Fix it before you print, or the release prints with the line blank.')
  })

  it('sends a blank address to the job, and a list of three reads with its commas', () => {
    expect(releasePaperBlanksWords(['address'])).toBe('The paper has a blank line for the property address. The property address is the job’s own address. Fix it before you print, or the release prints with the line blank.')
    expect(releasePaperBlanksWords(['county', 'owner', 'legal'])).toContain('for the county, the owner of record and the legal description.')
  })

  it('reads as plain words', () => {
    for (const blanks of [['owner', 'legal'], ['address'], ['county', 'owner', 'legal', 'address']] as const) expect(plainWordsFailures(releasePaperBlanksWords(blanks) ?? '')).toEqual([])
  })
})

describe('a saved release takes the records’ facts again, and says when it changed after its print (finding 812, v2.9238)', () => {
  const saved = { releasesFilingId: 'a1', county: 'Travis', ownerName: '', legalDescription: '', propertyAddress: '212 Larkspur Court, Austin, TX', paymentDate: '2026-11-20', notarizedYmd: '' }
  const record = { county: 'Travis', ownerName: 'Marisol Okafor', legalDescription: 'LOT 1 BLK 2 LARKSPUR SUBD', propertyAddress: '212 Larkspur Court, Austin, TX' }
  const WHO = { by: 'u1', name: 'Alex Rivera', at: '2026-12-02T18:00:00Z' }

  it('names each fact the records now give differently, and nothing when they agree', () => {
    expect(releaseRecordDrift(saved, record)).toEqual([
      { key: 'ownerName', saved: '', record: 'Marisol Okafor' },
      { key: 'legalDescription', saved: '', record: 'LOT 1 BLK 2 LARKSPUR SUBD' },
    ])
    expect(releaseRecordDrift({ ...saved, ...record }, record)).toEqual([])
  })

  it('never counts a record that holds nothing: the paper keeps the fact it has', () => {
    expect(releaseRecordDrift({ ...saved, ownerName: 'Marisol Okafor' }, { ...record, ownerName: '  ', legalDescription: '' })).toEqual([])
  })

  it('never counts a fact the row does not keep: the print draws that one from the record already', () => {
    expect(releaseRecordDrift({ releasesFilingId: 'a1', paymentDate: '2026-11-20' }, record)).toEqual([])
  })

  it('patches the drifted facts alone and keeps every other fact on the row', () => {
    const row = { ...saved, releaseInstrument: '2026-0431955', copiesSent: { ymd: '2026-12-01' } }
    expect(releaseRecordFactsPatch(row, record)).toEqual({ ...row, ownerName: 'Marisol Okafor', legalDescription: 'LOT 1 BLK 2 LARKSPUR SUBD' })
  })

  it('says to print again once the paper changed after its print, and names what changed', () => {
    const printed = releaseFactsPatch(saved, { printed: WHO })
    expect(releaseReprintWords(printed)).toBeNull()
    const corrected = releaseRecordFactsPatch(printed, record)
    expect(plainSentence(releaseReprintWords(corrected) ?? '')).toBe('The legal description and the owner of record changed after this release was printed Dec 2. Print it again before the notary signs.')
    expect(releaseReprintWords(corrected)).toContain(val('day', 'Dec 2'))
  })

  it('says to notarize again when the notary’s day is already kept', () => {
    const notarized = { ...releaseFactsPatch(saved, { printed: WHO }), notarizedYmd: '2026-12-02', paymentDate: '2026-11-21' }
    expect(plainSentence(releaseReprintWords(notarized) ?? '')).toBe('The payment date changed after this release was printed Dec 2. Print it again and have it notarized again.')
  })

  it('says nothing of a release never printed, and reads as plain words', () => {
    expect(releaseReprintWords(saved)).toBeNull()
    const corrected = releaseRecordFactsPatch(releaseFactsPatch(saved, { printed: WHO }), record)
    expect(plainWordsFailures(plainSentence(releaseReprintWords(corrected) ?? ''))).toEqual([])
  })
})

describe('one live release a lien: the database’s refusal (finding 817, v2.9240)', () => {
  it('knows the rule’s own refusal by its code and the index’s name', () => {
    expect(isOneLiveReleaseRefusal({ code: '23505', message: `duplicate key value violates unique constraint "${ONE_LIVE_RELEASE_INDEX}"` })).toBe(true)
    expect(isOneLiveReleaseRefusal({ code: '23505', message: 'duplicate key', details: `Key ... ${ONE_LIVE_RELEASE_INDEX}` })).toBe(true)
  })

  it('is not any other refusal', () => {
    expect(isOneLiveReleaseRefusal({ code: '23505', message: 'duplicate key value violates unique constraint "job_lien_filings_pkey"' })).toBe(false)
    expect(isOneLiveReleaseRefusal({ code: '42501', message: ONE_LIVE_RELEASE_INDEX })).toBe(false)
    expect(isOneLiveReleaseRefusal(null)).toBe(false)
    expect(isOneLiveReleaseRefusal('x')).toBe(false)
  })

  it('carries the name the migration gives the index, and says it in plain words', () => {
    expect(ONE_LIVE_RELEASE_INDEX).toBe('job_lien_filings_one_live_release_idx')
    const sql = readFileSync('supabase/migrations/20261203043643_one_live_release_a_lien.sql', 'utf8')
    expect(sql).toContain(`CREATE UNIQUE INDEX IF NOT EXISTS ${ONE_LIVE_RELEASE_INDEX}`)
    expect(sql).toContain("(fields ->> 'releasesFilingId')")
    expect(sql).toContain('voided_at IS NULL')
    expect(plainWordsFailures(RELEASE_OF_RECORD_WORDS.alreadyReleased)).toEqual([])
  })
})
