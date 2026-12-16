import { describe, expect, it } from 'vitest'
import { suitDeadlineFor } from './lienDeadlines'
import { lapsedLienIdsOf, LIEN_RELEASED_DOOR_WORDS, LIEN_RELEASED_KEEP_DAYS, LIEN_SUIT_AMBER_DAYS, LIEN_SUIT_RED_DAYS, lienChipNote, liensInBinWords, lienFlowOf, lienFlowPresses, lienReleaseHoldOf, paidLienNote, suitDayWords } from './lienInPlace'
import type { LienPayoffRow, LienPayoffStep } from './lienPayoff'

// Every job, number and day here is made up. Today is 2026-12-01.
const TODAY = '2026-12-01'
const row = (jobId: string, step: LienPayoffStep['step'], over: Partial<LienPayoffStep> = {}, open = step === 'money' ? 1200 : 0): LienPayoffRow =>
  ({ affidavitId: `a-${jobId}`, jobId, jobNumber: jobId, jobName: `ZZ Test ${jobId}`, open, step: { step, say: '', warn: null, warnTone: null, press: null, releaseId: null, paid: null, check: null, recordedYmd: null, ...over } }) as unknown as LienPayoffRow

// The last day each job's affidavit could have been filed. The suit day is a year on (`suitDeadlineFor`).
const DEADLINES: Record<string, string> = { '1203': '2025-12-19', '1187': '2026-01-28', '1164': '2026-02-25', '1232': '2026-06-15', '1098': '2025-11-10' }
const flow = (rows: LienPayoffRow[]) => lienFlowOf(rows, { todayYmd: TODAY, filingDeadline: (jobId) => DEADLINES[jobId] })

describe('lienFlowOf · every lien on record, where it stands after it is filed (v2.9141)', () => {
  it('keeps a lien whose saved release is held in place, with the hold on its chip (finding 985)', () => {
    // Payoffs puts the lien back on `money` when the bills owe again. The Board follows: not Paid awaiting release.
    const f = flow([row('1232', 'money', { savedHeld: true, releaseId: 'r-1232' }), row('1203', 'money', { savedHeld: true, releaseId: 'r-1203' }), row('1107', 'county')])
    expect(f.paid.map((l) => l.jobId)).toEqual(['1107'])
    const held = new Map(f.inPlace.map((l) => [l.jobId, l]))
    // A suit day far off: the hold alone, in amber.
    expect([held.get('1232')!.note, held.get('1232')!.tone]).toEqual(['release held', 'amber'])
    // A suit day close: the hold, then the days.
    expect([held.get('1203')!.note, held.get('1203')!.tone]).toEqual(['release held · 20 days', 'red'])
  })

  it('sorts by Payoffs’ own stop: owed is in place, paid waits on its release, a recorded release is released', () => {
    const f = flow([row('1232', 'money'), row('1122', 'release'), row('1140', 'bank'), row('1107', 'county'), row('1088', 'done', { recordedYmd: '2026-11-18' })])
    expect(f.inPlace.map((l) => l.jobId)).toEqual(['1232'])
    expect(f.paid.map((l) => [l.jobId, l.note])).toEqual([['1107', 'at the county'], ['1122', 'release owed'], ['1140', 'at the bank']])
    expect(f.released.map((l) => l.jobId)).toEqual(['1088'])
    expect(f.lapsed).toEqual([])
  })

  it('keeps a lien with nothing open and no payment in place, since Payoffs holds it on the money (punch list #477, finding 810)', () => {
    const f = flow([row('1232', 'money', { noPayment: true }, 0), row('1122', 'release')])
    expect(f.inPlace.map((l) => l.jobId)).toEqual(['1232'])
    expect(f.paid.map((l) => l.jobId)).toEqual(['1122'])
    expect(f.toRelease).toBe(1)
  })

  it('a lien in place carries its suit day, a year from the last day to file, with its days on the chip from ninety and red from thirty', () => {
    expect([LIEN_SUIT_AMBER_DAYS, LIEN_SUIT_RED_DAYS]).toEqual([90, 30])
    const f = flow([row('1232', 'money'), row('1164', 'money'), row('1187', 'money'), row('1203', 'money')])
    // The soonest suit day first.
    expect(f.inPlace.map((l) => [l.jobId, l.suitYmd, l.daysLeft, l.tone, l.note])).toEqual([
      ['1203', suitDeadlineFor('2025-12-19'), 20, 'red', '20 days'],
      ['1187', suitDeadlineFor('2026-01-28'), 58, 'amber', '58 days'],
      ['1164', suitDeadlineFor('2026-02-25'), 86, 'amber', '86 days'],
      ['1232', suitDeadlineFor('2026-06-15'), 196, 'quiet', ''],
    ])
    expect(f.inPlaceFoot).toBe('Next suit day Dec 21 · counsel is due on 3')
  })

  it('counsel is due on a lien inside the ninety days until a call is on record, and the line says how many were called (v2.9207)', () => {
    const called = { ...row('1187', 'money'), fields: { counselCalled: { ymd: '2026-11-30', by: 'u1', name: 'Alex Rivera', at: '2026-11-30T15:00:00.000Z' } } } as LienPayoffRow
    // A call recorded on a lien still outside the ninety days changes nothing.
    const early = { ...row('1232', 'money'), fields: { counselCalled: { ymd: '2026-11-30', by: 'u1', name: 'Alex Rivera', at: '' } } } as LienPayoffRow
    const f = flow([early, row('1164', 'money'), called, row('1203', 'money')])
    expect(f.counsel).toEqual([
      { affidavitId: 'a-1203', jobId: '1203', jobNumber: '1203', jobName: 'ZZ Test 1203', suitYmd: suitDeadlineFor('2025-12-19'), daysLeft: 20 },
      { affidavitId: 'a-1164', jobId: '1164', jobNumber: '1164', jobName: 'ZZ Test 1164', suitYmd: suitDeadlineFor('2026-02-25'), daysLeft: 86 },
    ])
    expect(f.inPlaceFoot).toBe('Next suit day Dec 21 · counsel is due on 2 · called on 1')
    // The called lien is on the list behind the line's door, where the call is taken back (v2.9271). The early call is not.
    expect(f.inPlaceDoor).toBe('Show ›')
    expect(f.counselCalled).toEqual([{ affidavitId: 'a-1187', jobId: '1187', jobNumber: '1187', jobName: 'ZZ Test 1187', call: { ymd: '2026-11-30', by: 'u1', name: 'Alex Rivera', at: '2026-11-30T15:00:00.000Z' } }])
    // The called lien keeps its chip and its days: only the row and the count leave.
    expect(f.inPlace.map((l) => [l.jobId, l.note])).toEqual([['1203', '20 days'], ['1187', '58 days'], ['1164', '86 days'], ['1232', '']])
    // With no call on record the line is as it was, and it ends with no door.
    expect(flow([row('1203', 'money')]).inPlaceFoot).toBe('Next suit day Dec 21 · counsel is due on 1')
    expect([flow([row('1203', 'money')]).inPlaceDoor, flow([row('1203', 'money')]).counselCalled]).toEqual(['', []])
    expect(flow([row('1232', 'money')]).counsel).toEqual([])
  })

  it('never guesses a suit day: a lien whose job’s filing deadline does not read stands in place with no day and no colour', () => {
    const f = flow([row('1999', 'money'), row('1232', 'money')])
    expect(f.inPlace.map((l) => [l.jobId, l.suitYmd, l.daysLeft, l.tone, l.note])).toEqual([
      ['1232', suitDeadlineFor('2026-06-15'), 196, 'quiet', ''],
      ['1999', null, null, 'quiet', ''],
    ])
    expect(flow([row('1999', 'money')]).inPlaceFoot).toBe('')
  })

  it('a lien still owed whose suit day has passed is lapsed, a closed end, and not in place', () => {
    const f = flow([row('1098', 'money'), row('1232', 'money')])
    expect(f.lapsed.map((l) => [l.jobId, l.daysLeft != null && l.daysLeft < 0])).toEqual([['1098', true]])
    expect(f.inPlace.map((l) => l.jobId)).toEqual(['1232'])
    // Paid, it waits on its release instead: no suit is needed.
    expect(flow([row('1098', 'release')]).lapsed).toEqual([])
  })

  it('an answered lapsed lien leaves the closed end, stays in reach for good with its answer, and the line counts it (v2.9201, v2.9270)', () => {
    const answered = (jobId: string, answer: string, at: string): LienPayoffRow => ({ ...row(jobId, 'money'), fields: { lapsedAnswer: { answer, by: 'u1', name: 'Alex Rivera', at } } }) as LienPayoffRow
    const DAYS = { ...DEADLINES, '1097': '2025-10-01', '1096': '2025-09-01' }
    const f = lienFlowOf([row('1098', 'money'), answered('1097', 'suit_filed', '2026-11-20T15:00:00.000Z'), answered('1096', 'let_lapse', '2026-08-01T15:00:00.000Z')], { todayYmd: TODAY, filingDeadline: (jobId) => DAYS[jobId as keyof typeof DAYS] })
    expect(f.lapsed.map((l) => [l.jobId, l.jobName, l.answer])).toEqual([['1098', 'ZZ Test 1098', undefined]])
    // An answer four months old is still in reach (the owner, 2026-12-03): the newest answer first.
    expect(f.lapsedAnswered!.map((l) => [l.jobId, l.note, l.answer?.answer, l.answer?.name])).toEqual([
      ['1097', 'Suit was filed', 'suit_filed', 'Alex Rivera'],
      ['1096', 'Let it lapse, ask the attorney', 'let_lapse', 'Alex Rivera'],
    ])
    expect([f.lapsedFoot, f.lapsedDoor]).toEqual(['2 answered', 'Show ›'])
    // With none answered the line and its door are empty.
    const none = flow([row('1098', 'money')])
    expect([none.lapsedAnswered, none.lapsedFoot, none.lapsedDoor]).toEqual([[], '', ''])
    // An answer on a lien still inside its suit day changes nothing: the lien stands in place.
    expect(lienFlowOf([answered('1232', 'released', '2026-11-20T15:00:00.000Z')], { todayYmd: TODAY, filingDeadline: (jobId) => DEADLINES[jobId] }).inPlace.map((l) => l.jobId)).toEqual(['1232'])
  })

  it('a released lien stays ninety days from the county’s day, says when its copy is still to mail, and older ones are counted', () => {
    expect(LIEN_RELEASED_KEEP_DAYS).toBe(90)
    const f = flow([row('1075', 'done', { recordedYmd: '2026-11-18', copiesOwed: true }), row('1088', 'done', { recordedYmd: '2026-09-02' }), row('1001', 'done', { recordedYmd: '2026-09-01' }), row('1002', 'done', { recordedYmd: '2025-03-01' })])
    expect(f.released.map((l) => [l.jobId, l.note])).toEqual([['1075', 'copy to mail'], ['1088', '']])
    expect(f.releasedOlder).toBe(2)
    expect(f.releasedFoot).toBe('The last 90 days · 2 older on Payoffs')
    expect(flow([row('1075', 'done', { recordedYmd: '2026-11-18' })]).releasedFoot).toBe('The last 90 days')
    expect(flow([]).releasedFoot).toBe('')
  })

  it('Show all lists every released lien, the older ones too, and the line offers the way back (v2.9159)', () => {
    const rows = [row('1075', 'done', { recordedYmd: '2026-11-18', copiesOwed: true }), row('1088', 'done', { recordedYmd: '2026-09-02' }), row('1001', 'done', { recordedYmd: '2026-09-01' }), row('1002', 'done', { recordedYmd: '2025-03-01', copiesOwed: true })]
    const last = flow(rows)
    expect([last.releasedAll, last.releasedDoor]).toEqual([false, LIEN_RELEASED_DOOR_WORDS.all])
    expect(LIEN_RELEASED_DOOR_WORDS).toEqual({ all: 'Show all ›', last: 'The last 90 days ›' })
    const all = lienFlowOf(rows, { todayYmd: TODAY, filingDeadline: (jobId) => DEADLINES[jobId], keepAll: true })
    expect(all.released.map((l) => [l.jobId, l.note])).toEqual([['1001', ''], ['1002', 'copy to mail'], ['1075', 'copy to mail'], ['1088', '']])
    // The count of older ones is still made, so the line can say how many the door added.
    expect(all.releasedOlder).toBe(2)
    expect(all.releasedFoot).toBe('Every released lien · 2 older than 90 days')
    expect([all.releasedAll, all.releasedDoor]).toEqual([true, LIEN_RELEASED_DOOR_WORDS.last])
    // An older release whose copy has not gone out counts on the press once it is listed.
    expect([last.copiesToMail, all.copiesToMail]).toEqual([1, 2])
  })

  it('the line has no door while no released lien is older than the ninety days, whichever way it is asked', () => {
    const rows = [row('1075', 'done', { recordedYmd: '2026-11-18' })]
    expect(flow(rows).releasedDoor).toBe('')
    const all = lienFlowOf(rows, { todayYmd: TODAY, filingDeadline: () => null, keepAll: true })
    expect([all.releasedDoor, all.releasedFoot]).toEqual(['', 'The last 90 days'])
    // Only older ones: the bin is empty and its line still offers them.
    const old = flow([row('1002', 'done', { recordedYmd: '2025-03-01' })])
    expect([old.released.length, old.releasedFoot, old.releasedDoor]).toEqual([0, 'The last 90 days · 1 older on Payoffs', 'Show all ›'])
  })

  it('a job with two filed liens is one chip a bin, the sooner day kept', () => {
    const two = [row('1203', 'money'), { ...row('1203', 'money'), affidavitId: 'a-second' }]
    expect(flow(two).inPlace).toHaveLength(1)
  })

  it('counts every lien of a job with two, and the job’s one chip is the lien that asks the most (punch list #479 step 9, finding 818)', () => {
    const second = (step: LienPayoffStep['step'], over: Partial<LienPayoffStep> = {}): LienPayoffRow => ({ ...row('1122', step, over), affidavitId: 'a-1122-second' })
    // One release saved and one still owed: the chip is the owed one, wherever it sits in the list.
    for (const rows of [[row('1122', 'county'), second('release')], [second('release'), row('1122', 'county')]]) {
      const f = flow(rows)
      expect(f.paid.map((l) => [l.affidavitId, l.note])).toEqual([['a-1122-second', 'release owed']])
      expect(f.toRelease).toBe(1)
    }
    // Two releases owed on one job: one chip, and both are counted and listed for To do.
    const both = flow([row('1122', 'release'), second('release')])
    expect(both.paid).toHaveLength(1)
    expect(both.toRelease).toBe(2)
    expect(both.owed!.filter((o) => o.owes === 'release').map((o) => o.affidavitId)).toEqual(['a-1122', 'a-1122-second'])
    expect(lienFlowPresses(both).find((p) => p.bin === 'paid')?.label).toBe('Make 2 releases ›')
    // Two recorded releases, one with its copy still to mail: the chip says so, and the copy is counted.
    const copies = flow([row('1122', 'done', { recordedYmd: '2026-11-18' }), second('done', { recordedYmd: '2026-11-20', copiesOwed: true })])
    expect(copies.released.map((l) => [l.affidavitId, l.note])).toEqual([['a-1122-second', 'copy to mail']])
    expect(copies.copiesToMail).toBe(1)
  })

  it('the job’s one chip says how many of its liens stand in the bin, and a job with one says nothing (the owner’s pick, 2026-12-03)', () => {
    const second = (step: LienPayoffStep['step'], over: Partial<LienPayoffStep> = {}): LienPayoffRow => ({ ...row('1122', step, over), affidavitId: 'a-1122-second' })
    expect([liensInBinWords(0), liensInBinWords(1), liensInBinWords(2), liensInBinWords(3)]).toEqual(['', '', '2 liens', '3 liens'])
    expect(lienChipNote({ note: 'release owed', liens: 2 })).toBe('release owed · 2 liens')
    expect(lienChipNote({ note: '', liens: 2 })).toBe('2 liens')
    expect(lienChipNote({ note: 'release owed' })).toBe('release owed')
    expect(lienChipNote({ note: '' })).toBe('')
    // Two owed on one job: the chip counts both. The lien's own words stay as they were, so *copy to mail* is still read.
    const both = flow([row('1122', 'release'), second('release'), row('1140', 'release')])
    expect(both.paid.map((l) => [l.jobNumber, l.note, l.liens ?? null, lienChipNote(l)])).toEqual(expect.arrayContaining([['1122', 'release owed', 2, 'release owed · 2 liens'], ['1140', 'release owed', null, 'release owed']]))
    // One saved and one owed stand in the same bin, so the chip counts two there as well.
    expect(flow([row('1122', 'county'), second('release')]).paid.map((l) => lienChipNote(l))).toEqual(['release owed · 2 liens'])
    // Two liens of one job in different bins are one each, and neither chip counts.
    const apart = flow([row('1122', 'release'), second('done', { recordedYmd: '2026-11-20' })])
    expect([...apart.paid, ...apart.released].map((l) => l.liens ?? null)).toEqual([null, null])
    // Two in place on one job, and two recorded with one copy to mail.
    expect(flow([row('1203', 'money'), { ...row('1203', 'money'), affidavitId: 'a-second' }]).inPlace.map((l) => l.liens)).toEqual([2])
    expect(flow([row('1122', 'done', { recordedYmd: '2026-11-18' }), second('done', { recordedYmd: '2026-11-20', copiesOwed: true })]).released.map((l) => lienChipNote(l))).toEqual(['copy to mail · 2 liens'])
  })

  it('hands the desk what holds each job’s release, as Payoffs reads it (finding 818)', () => {
    const atBank = { state: 'at_bank', cleared: false, clearsYmd: '2026-12-08', check: null } as unknown as LienPayoffStep['check']
    const noDeposit = { state: 'no_deposit', cleared: false, clearsYmd: null, check: null } as unknown as LienPayoffStep['check']
    expect(lienReleaseHoldOf(row('1140', 'bank', { check: atBank }).step)).toEqual({ waits: { ymd: '2026-12-08' } })
    expect(lienReleaseHoldOf(row('1140', 'bank', { check: noDeposit }).step)).toEqual({ waits: { ymd: null } })
    expect(lienReleaseHoldOf(row('1232', 'money', { noPayment: true }, 0).step)).toEqual({ noPayment: true })
    for (const step of ['money', 'release', 'county', 'done'] as const) expect(lienReleaseHoldOf(row('1122', step).step)).toBeNull()
    const f = flow([row('1140', 'bank', { check: atBank }), row('1232', 'money', { noPayment: true }, 0), row('1122', 'release')])
    expect(f.holds).toEqual({ '1140': { waits: { ymd: '2026-12-08' } }, '1232': { noPayment: true } })
  })

  it('a paid lien the bank sent back is red', () => {
    expect(flow([row('1140', 'county', { warnTone: 'red' })]).paid[0]!.tone).toBe('red')
  })
})

describe('lienFlowPresses · one press a bin past the filing, named for its act with its count (v2.9142)', () => {
  it('Lien in place has the Payoffs door, Paid awaiting release counts the releases owed now, Lien released the copies to mail', () => {
    const f = flow([row('1232', 'money'), row('1122', 'release'), row('1123', 'release'), row('1140', 'bank'), row('1107', 'county'), row('1075', 'done', { recordedYmd: '2026-11-18', copiesOwed: true }), row('1088', 'done', { recordedYmd: '2026-11-20' })])
    expect([f.toRelease, f.copiesToMail]).toEqual([2, 1])
    expect(lienFlowPresses(f).map((p) => [p.bin, p.label, p.quiet])).toEqual([
      ['in_place', 'Someone paid ›', true],
      ['paid', 'Make 2 releases ›', false],
      ['released', 'Mail 1 copy ›', false],
    ])
    expect(lienFlowPresses(flow([row('1122', 'release')])).map((p) => p.label)).toEqual(['Make 1 release ›'])
  })

  it('a bin with nothing to do has no press: a lien at the bank or the county waits on someone else', () => {
    expect(lienFlowPresses(flow([row('1140', 'bank'), row('1107', 'county'), row('1088', 'done', { recordedYmd: '2026-11-20' })]))).toEqual([])
    expect(lienFlowPresses(flow([]))).toEqual([])
  })
})

describe('suitDayWords · a suit day says its year when it is not this year (v2.9145, finding 765)', () => {
  it('the line under Lien in place does not let a day a year off read as two weeks off', () => {
    // The walk of 2026-12-01: the line read "Next suit day Dec 15" for a lien with 379 days left.
    const far = lienFlowOf([row('1232', 'money')], { todayYmd: TODAY, filingDeadline: () => '2026-12-15' })
    expect(far.inPlace[0]!.daysLeft).toBe(379)
    expect(far.inPlaceFoot).toBe('Next suit day Dec 15, 2027 · counsel is due on none')
    // A day in this year keeps its short words, with the count of liens counsel is due on.
    expect(flow([row('1203', 'money')]).inPlaceFoot).toBe('Next suit day Dec 21 · counsel is due on 1')
  })

  it('names the year for any other year, ahead or behind, and never for this one', () => {
    expect(suitDayWords('2027-01-04', '2026-12-01')).toBe('Jan 4, 2027')
    expect(suitDayWords('2026-12-31', '2026-12-01')).toBe('Dec 31')
    expect(suitDayWords('2025-12-31', '2026-01-02')).toBe('Dec 31, 2025')
  })
})

describe('a paid lien counts the ten days from a written request, and counsel’s count is always said (v2.9156)', () => {
  const asked = (jobId: string, step: LienPayoffStep['step'], askedYmd: string): LienPayoffRow => ({ ...row(jobId, step), askedYmd })

  it('a release asked for in writing says its days on the chip, amber, and red once the day has passed', () => {
    // Asked Nov 25: due Dec 5, four days off. Asked Nov 21: due today. Asked Nov 19: due Nov 29, two days ago.
    const f = flow([asked('1122', 'release', '2026-11-25'), asked('1123', 'release', '2026-11-21'), asked('1124', 'release', '2026-11-19'), row('1125', 'release')])
    expect(f.paid.map((l) => [l.jobId, l.note, l.tone, l.releaseDueYmd, l.releaseDaysLeft])).toEqual([
      ['1124', 'release 2 days late', 'red', '2026-11-29', -2],
      ['1123', 'release due today', 'amber', '2026-12-01', 0],
      ['1122', 'release due in 4 days', 'amber', '2026-12-05', 4],
      ['1125', 'release owed', 'quiet', null, null],
    ])
    // The press still counts every release the office is to make now, whatever its chip says.
    expect(f.toRelease).toBe(4)
    expect(lienFlowPresses(f).find((p) => p.bin === 'paid')?.label).toBe('Make 4 releases ›')
  })

  it('a lien that waits on the bank or the county keeps that place in front of its days, and gives the bin no press', () => {
    const f = flow([asked('1140', 'bank', '2026-11-25'), asked('1107', 'county', '2026-11-30')])
    expect(f.paid.map((l) => [l.jobId, l.note, l.tone])).toEqual([
      ['1140', 'at the bank · due in 4 days', 'amber'],
      ['1107', 'at the county · due in 9 days', 'amber'],
    ])
    expect(f.toRelease).toBe(0)
  })

  it('the words for each place and each count', () => {
    expect(paidLienNote('release', null)).toBe('release owed')
    expect(paidLienNote('bank', null)).toBe('at the bank')
    expect(paidLienNote('county', null)).toBe('at the county')
    expect(paidLienNote('release', 1)).toBe('release due in 1 day')
    expect(paidLienNote('release', -1)).toBe('release 1 day late')
    expect(paidLienNote('county', 0)).toBe('at the county · due today')
    expect(paidLienNote('bank', -3)).toBe('at the bank · 3 days late')
  })

  it('a day that is not a day gives no count: the chip says where the release stands', () => {
    expect(flow([asked('1122', 'release', '')]).paid[0]!.note).toBe('release owed')
    expect(flow([asked('1122', 'release', 'soon')]).paid[0]!.releaseDueYmd).toBeNull()
  })

  it('the line under Lien in place says counsel’s count when it is none (finding 766)', () => {
    // 1232's suit day is 196 days off, past the ninety: counsel is due on none, and the line says so.
    expect(flow([row('1232', 'money')]).inPlaceFoot).toBe('Next suit day Jun 15, 2027 · counsel is due on none')
    expect(flow([row('1232', 'money'), row('1203', 'money')]).inPlaceFoot).toBe('Next suit day Dec 21 · counsel is due on 1')
    // No suit day reads: the line is empty, as before. No count is made up.
    expect(flow([row('1999', 'money')]).inPlaceFoot).toBe('')
  })

  it('lists each lien the bins count, one by one, for To do: a release owed, a copy to mail, a lien at the bank (v2.9163)', () => {
    const f = flow([
      asked('1122', 'release', '2026-11-25'),
      { ...row('1125', 'release', { paid: { ymd: '2026-11-12', way: 'check 1041' } }) },
      row('1126', 'bank', { paid: { ymd: '2026-11-28', way: 'check 1077' } }),
      row('1127', 'county'),
      row('1075', 'done', { recordedYmd: '2026-11-18', copiesOwed: true }),
      row('1076', 'done', { recordedYmd: '2026-11-20' }),
      row('1203', 'money'),
    ])
    expect((f.owed ?? []).map((o) => [o.owes, o.jobId, o.paidYmd, o.askedYmd, o.dueYmd, o.daysLeft, o.recordedYmd])).toEqual([
      ['release', '1122', '', '2026-11-25', '2026-12-05', 4, ''],
      ['release', '1125', '2026-11-12', '', null, null, ''],
      ['copy', '1075', '', '', null, null, '2026-11-18'],
      ['bank', '1126', '2026-11-28', '', null, null, ''],
    ])
    // The rows and the bins' presses count the same liens.
    expect((f.owed ?? []).filter((o) => o.owes === 'release')).toHaveLength(f.toRelease)
    expect((f.owed ?? []).filter((o) => o.owes === 'copy')).toHaveLength(f.copiesToMail)
    // A lien at the county, a release whose copy went out and a lien still owed ask nothing of To do.
    expect((f.owed ?? []).some((o) => ['1127', '1076', '1203'].includes(o.jobId))).toBe(false)
  })
})

describe('the liens the desk stops asking a mailing for (finding 1008)', () => {
  it('names every lien past its suit day, answered or not, and nothing before the flow is read', () => {
    const lien = (affidavitId: string) => ({ affidavitId }) as never
    expect([...lapsedLienIdsOf({ lapsed: [lien('a1')], lapsedAnswered: [lien('a2')] })].sort()).toEqual(['a1', 'a2'])
    expect(lapsedLienIdsOf({ lapsed: [lien('a1')] }).has('a1')).toBe(true)
    expect(lapsedLienIdsOf(null).size).toBe(0)
    expect(lapsedLienIdsOf(undefined).size).toBe(0)
  })

  it('names both liens of a job whose two liens are past their suit day, though the closed end draws one line (finding 1017)', () => {
    // Job 1098's suit day is past. It has two filed liens, both still owed.
    const second = { ...row('1098', 'money'), affidavitId: 'a-1098-b' } as LienPayoffRow
    const f = flow([row('1098', 'money'), second, row('1232', 'money')])
    // One line on the Board for the job, counting two.
    expect(f.lapsed.map((l) => [l.jobId, l.liens])).toEqual([['1098', 2]])
    // Both liens are named, so neither is asked for its mailing. A lien in place is not.
    expect([...lapsedLienIdsOf(f)].sort()).toEqual(['a-1098', 'a-1098-b'])
    expect(f.lapsedLienIds?.slice().sort()).toEqual(['a-1098', 'a-1098-b'])
  })
})
