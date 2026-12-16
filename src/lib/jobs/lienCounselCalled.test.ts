import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { COUNSEL_CALLED_DOOR, COUNSEL_CALLED_FIELD, COUNSEL_CALLED_NONE, COUNSEL_CALLED_NOTE, COUNSEL_CALLED_OFFICE_ONLY, COUNSEL_CALLED_SUB, COUNSEL_CALLED_TITLE, COUNSEL_ROW_PRESS, COUNSEL_TAKE_BACK, buildCounselWindow, counselCalledFoot, counselCalledNow, counselCalledPatch, counselCalledRow, counselCalledToast, counselDayProblem, counselTakeBackToast, readCounselCalled } from './lienCounselCalled'

// Every name, job and day here is made up. Today is 2026-12-02.
const TODAY = '2026-12-02'
const WHO = { id: 'u1', name: ' Alex Rivera ' }
const AT = '2026-12-02T15:00:00.000Z'

describe('the call to counsel, kept on the lien (v2.9207, punch list #472 step 8)', () => {
  it('the press makes the call with its day and who pressed, and the row gives it back', () => {
    const call = counselCalledNow('2026-12-01', WHO, AT)
    expect(call).toEqual({ ymd: '2026-12-01', by: 'u1', name: 'Alex Rivera', at: AT })
    expect(readCounselCalled(counselCalledPatch({}, call))).toEqual(call)
  })

  it('the patch keeps every other field on the lien, and null takes the call off', () => {
    const fields = { releaseAskedYmd: '2026-11-20', lapsedAnswer: { answer: 'suit_filed', by: 'u2', name: 'Sam', at: AT }, claimant: 'ZZ Test' }
    const kept = counselCalledPatch(fields, counselCalledNow('2026-12-02', WHO, AT))
    expect(kept).toEqual({ ...fields, [COUNSEL_CALLED_FIELD]: { ymd: '2026-12-02', by: 'u1', name: 'Alex Rivera', at: AT } })
    expect(counselCalledPatch(kept, null)).toEqual(fields)
    expect(fields).not.toHaveProperty(COUNSEL_CALLED_FIELD)
  })

  it('reads nothing off a row with no call or a broken one', () => {
    for (const fields of [null, undefined, 'x', [], {}, { [COUNSEL_CALLED_FIELD]: null }, { [COUNSEL_CALLED_FIELD]: { ymd: 'Dec 2', by: 'u1' } }, { [COUNSEL_CALLED_FIELD]: { by: 'u1', at: AT } }]) expect(readCounselCalled(fields)).toBeNull()
  })

  it('a day is needed and cannot be after today', () => {
    expect(counselDayProblem('2026-12-02', TODAY)).toBeNull()
    expect(counselDayProblem('2026-11-15', TODAY)).toBeNull()
    expect(counselDayProblem('', TODAY)).toBe('Pick the day counsel was called.')
    expect(counselDayProblem('2026-12-03', TODAY)).toBe('That day has not come yet. Pick the day counsel was called.')
  })

  it('the window says the suit day and how far off it is, and its press names the act', () => {
    const w = buildCounselWindow({ jobNumber: '1203', jobName: ' ZZ Test Oak St ', suitYmd: '2026-12-19', daysLeft: 17, todayYmd: TODAY })
    expect([w.title, w.sub, w.press, w.dayLabel]).toEqual(['Call counsel', '1203 · ZZ Test Oak St', 'Record the call on 1203', 'The day counsel was called'])
    expect(w.lines[0]).toBe('The last day to file suit on this lien is Dec 19. That is 17 days away.')
    expect(w.note).toContain('does not judge the law')
    // A suit day in another year says its year, and the day itself reads as today.
    expect(buildCounselWindow({ jobNumber: '1203', jobName: '', suitYmd: '2027-01-12', daysLeft: 41, todayYmd: TODAY }).lines[0]).toBe('The last day to file suit on this lien is Jan 12, 2027. That is 41 days away.')
    expect(buildCounselWindow({ jobNumber: '', jobName: '', suitYmd: TODAY, daysLeft: 0, todayYmd: TODAY }).lines[0]).toBe('The last day to file suit on this lien is Dec 2. That is today.')
    expect(buildCounselWindow({ jobNumber: '1203', jobName: '', suitYmd: '2026-12-03', daysLeft: 1, todayYmd: TODAY }).lines[0]).toContain('That is 1 day away.')
  })

  it('the row’s press, the line’s count and the toast', () => {
    expect(COUNSEL_ROW_PRESS).toBe('Call counsel ›')
    expect([counselCalledFoot(0), counselCalledFoot(2)]).toEqual(['', 'called on 2'])
    expect(counselCalledToast('1203', '2026-12-01', TODAY)).toBe('Recorded on 1203: counsel was called Dec 1.')
  })
})

describe('the way back for a recorded call (v2.9271, punch list #472 step 8’s rule)', () => {
  const call = counselCalledNow('2026-12-01', WHO, AT)

  it('each called lien is a row with its job, the day of the call and who recorded it', () => {
    expect(counselCalledRow({ affidavitId: 'a1203', jobNumber: '1203', jobName: ' ZZ Test Oak St ', call }, TODAY)).toEqual({ affidavitId: 'a1203', job: '1203 · ZZ Test Oak St', say: 'Called Dec 1. Alex Rivera recorded it.' })
    // A call from another year says its year, and a call with no name says the day alone.
    expect(counselCalledRow({ affidavitId: 'a1', jobNumber: '1203', jobName: '', call: { ...call, ymd: '2025-12-01', name: ' ' } }, TODAY)).toEqual({ affidavitId: 'a1', job: '1203', say: 'Called Dec 1, 2025.' })
  })

  it('the door, the press and the toast name their act', () => {
    expect([COUNSEL_CALLED_DOOR, COUNSEL_CALLED_TITLE, COUNSEL_TAKE_BACK]).toEqual(['Show ›', 'Counsel was called', 'Take the call back'])
    expect(counselTakeBackToast('1203')).toBe('The call to counsel is off 1203. It is back in To do.')
    expect(counselTakeBackToast('')).toBe('The call to counsel is off the lien. It is back in To do.')
  })

  it('every sentence a first-timer reads is in plain words', () => {
    for (const words of [COUNSEL_CALLED_SUB, COUNSEL_CALLED_NOTE, COUNSEL_CALLED_NONE, COUNSEL_CALLED_OFFICE_ONLY, counselTakeBackToast('1203'), counselCalledRow({ affidavitId: 'a', jobNumber: '1203', jobName: 'ZZ Test', call }, TODAY).say]) expect(plainWordsFailures(words)).toEqual([])
  })
})
