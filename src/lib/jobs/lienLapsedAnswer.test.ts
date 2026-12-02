import { describe, expect, it } from 'vitest'
import { sentenceParts } from '../valuesInPlace'
import {
  LAPSED_ANSWER_FIELD,
  LAPSED_ANSWER_KEEP_DAYS,
  LAPSED_OFFICE_ONLY,
  buildLapsedWindow,
  lapsedAnswerInReach,
  lapsedAnswerKeptWords,
  lapsedAnswerNow,
  lapsedAnswerPatch,
  lapsedAnswerPress,
  lapsedAnswerToast,
  lapsedAnsweredFoot,
  lapsedTakeBackToast,
  readLapsedAnswer,
  type LapsedAnswer,
} from './lienLapsedAnswer'

// Every name, job and day here is made up. Today is 2026-12-02.
const TODAY = '2026-12-02'
const WHO = { id: 'u1', name: ' Alex Rivera ' }
const AT = '2026-12-02T15:00:00.000Z'
const plain = (marked: string) => sentenceParts(marked).map((p) => (typeof p === 'string' ? p : p.text)).join('')

describe('a lapsed lien’s answer, kept on the lien (v2.9201, punch list #472 step 7)', () => {
  it('the press makes the answer with who and when, and the row gives it back', () => {
    const answer = lapsedAnswerNow('suit_filed', WHO, AT)
    expect(answer).toEqual({ answer: 'suit_filed', by: 'u1', name: 'Alex Rivera', at: AT })
    expect(readLapsedAnswer(lapsedAnswerPatch({}, answer))).toEqual(answer)
  })

  it('the patch keeps every other field on the lien, and null takes the answer off', () => {
    const fields = { releaseAskedYmd: '2026-11-20', fundsConfirmed: { by: 'u2', name: 'Sam', at: AT, note: '' }, claimant: 'ZZ Test' }
    const kept = lapsedAnswerPatch(fields, lapsedAnswerNow('let_lapse', WHO, AT))
    expect(kept).toEqual({ ...fields, [LAPSED_ANSWER_FIELD]: { answer: 'let_lapse', by: 'u1', name: 'Alex Rivera', at: AT } })
    expect(lapsedAnswerPatch(kept, null)).toEqual(fields)
    // The caller's copy is never changed.
    expect(fields).not.toHaveProperty(LAPSED_ANSWER_FIELD)
  })

  it('reads nothing off a row with no answer or a broken one', () => {
    for (const fields of [null, undefined, 'x', [], {}, { [LAPSED_ANSWER_FIELD]: null }, { [LAPSED_ANSWER_FIELD]: { answer: 'paid', at: AT } }, { [LAPSED_ANSWER_FIELD]: { answer: 'released' } }]) expect(readLapsedAnswer(fields)).toBeNull()
  })

  it('an answered lien stays in reach for ninety days from its answer', () => {
    expect(LAPSED_ANSWER_KEEP_DAYS).toBe(90)
    const on = (at: string): LapsedAnswer => ({ answer: 'released', by: 'u1', name: 'Alex', at })
    expect(lapsedAnswerInReach(on('2026-12-02T15:00:00.000Z'), TODAY)).toBe(true)
    expect(lapsedAnswerInReach(on('2026-09-03T15:00:00.000Z'), TODAY)).toBe(true)
    expect(lapsedAnswerInReach(on('2026-09-02T15:00:00.000Z'), TODAY)).toBe(false)
    // A day that does not read is kept in reach, so the answer can still be taken back.
    expect(lapsedAnswerInReach(on('not a day'), TODAY)).toBe(true)
  })

  it('the bin’s press and its line count their liens', () => {
    expect(lapsedAnswerPress(1)).toBe('Answer 1 ›')
    expect(lapsedAnswerPress(3)).toBe('Answer 3 ›')
    expect(lapsedAnsweredFoot(0)).toBe('')
    expect(lapsedAnsweredFoot(2)).toBe('2 answered in the last 90 days')
  })
})

describe('the window on a lapsed lien', () => {
  const facts = { jobNumber: '1098', jobName: ' ZZ Test Oak St ', suitYmd: '2026-11-10', todayYmd: TODAY, answer: null, canAnswer: true }

  it('says which day passed, where it comes from, and offers the three answers, each press naming its act', () => {
    const w = buildLapsedWindow(facts)
    expect(w.title).toBe('The suit day has passed')
    expect(w.sub).toBe('1098 · ZZ Test Oak St')
    expect(w.closed).toEqual(['The last day to file suit on this lien was Nov 10.', 'Nothing on record says a payment came in or a release was recorded.'])
    expect(w.from.note).toContain('does not judge the law')
    expect(w.answers.map((a) => [a.key, a.title, a.press, a.kept])).toEqual([
      ['suit_filed', 'Suit was filed', 'Record suit filed on 1098', false],
      ['released', 'Released', 'Record 1098 released', false],
      ['let_lapse', 'Let it lapse, ask the attorney', 'Record 1098 lapsed', false],
    ])
    expect([w.kept, w.takeBack, w.readOnly]).toEqual([null, null, null])
  })

  it('a suit day in another year says its year, and a day that does not read is not guessed', () => {
    expect(buildLapsedWindow({ ...facts, suitYmd: '2025-11-10' }).closed[0]).toBe('The last day to file suit on this lien was Nov 10, 2025.')
    expect(buildLapsedWindow({ ...facts, suitYmd: null }).closed[0]).toBe('The last day to file suit on this lien has passed.')
  })

  it('an answered lien says its answer with who and when, marks that answer, and offers the way back', () => {
    const answer = lapsedAnswerNow('suit_filed', WHO, AT)
    const w = buildLapsedWindow({ ...facts, answer })
    expect(plain(w.kept!)).toBe('Alex Rivera answered Suit was filed on Dec 2.')
    expect(w.takeBack).toBe('Take the answer back')
    expect(w.answers.map((a) => a.kept)).toEqual([true, false, false])
    expect(plain(lapsedAnswerKeptWords({ ...answer, name: '' }, TODAY))).toBe('Someone answered Suit was filed on Dec 2.')
  })

  it('someone who is not the office reads the answer and is offered no press', () => {
    const w = buildLapsedWindow({ ...facts, answer: lapsedAnswerNow('released', WHO, AT), canAnswer: false })
    expect(w.answers).toEqual([])
    expect(w.takeBack).toBeNull()
    expect(w.readOnly).toBe(LAPSED_OFFICE_ONLY)
    expect(plain(w.kept!)).toBe('Alex Rivera answered Released on Dec 2.')
  })

  it('each write has its own words afterwards', () => {
    expect(lapsedAnswerToast('1098', 'let_lapse')).toBe('Recorded on 1098: Let it lapse, ask the attorney.')
    expect(lapsedTakeBackToast('1098')).toBe('The answer is off 1098. It is back at the closed end.')
  })
})
