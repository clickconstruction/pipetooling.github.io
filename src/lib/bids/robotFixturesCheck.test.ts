import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { plainSentence } from '../valuesInPlace'
import {
  CHECK_BLIND_WORDS,
  CHECK_MISSED_WAIT_WORDS,
  CHECK_MISSED_WORDS,
  CHECK_ROW_COLUMNS,
  CHECK_SET_ASIDE_REASONS,
  checkAnswerOf,
  checkAnswerRefusal,
  checkCostWords,
  checkFoundWords,
  checkMinutes,
  checkPercent,
  checkProgressWords,
  checkReasonOf,
  checkReasonWords,
  checkScorePercent,
  checkScoreWords,
  checkSheetsWords,
  checkStage,
  checkTakeIds,
  checkTakeLabel,
  checkTakenCount,
  checkTakenWords,
  checkTally,
  countWords,
  fixturesWindowOpen,
  missedRowRefusal,
  missedRowWords,
  type CheckRow,
} from './robotFixturesCheck'

const row = (over: Partial<CheckRow>): CheckRow => ({ id: 'r1', tag: 'WC-1', name: 'Water closet', count: 14, sequence_order: 1, ...over })

describe('where the check stands', () => {
  const base = { beside: true, sent: false, hasPull: true, sealed: false, touched: 0, pull: { check_opened_at: null, checked_at: null } }

  it('is shut on a bid beside her once the robot has written its fixtures, before its seal', () => {
    expect(checkStage(base)).toBe('shut')
    expect(checkStage({ ...base, pull: null })).toBe('shut')
    expect(checkStage({ ...base, sealed: true })).toBe('shut')
  })

  it('opens with her press and is checked at the last answer', () => {
    expect(checkStage({ ...base, pull: { check_opened_at: '2026-12-07T15:00:00Z', checked_at: null } })).toBe('open')
    expect(checkStage({ ...base, pull: { check_opened_at: '2026-12-07T15:00:00Z', checked_at: '2026-12-07T15:04:00Z' } })).toBe('checked')
  })

  it('draws nothing on a blind bid, a sent bid or a bid with no fixtures yet', () => {
    expect(checkStage({ ...base, beside: false })).toBe('none')
    expect(checkStage({ ...base, sent: true })).toBe('none')
    expect(checkStage({ ...base, hasPull: false })).toBe('none')
  })

  it('owes no check on a bid set Beside me after she used the window at the seal', () => {
    expect(checkStage({ ...base, sealed: true, touched: 2 })).toBe('none')
    expect(checkStage({ ...base, sealed: false, touched: 2 })).toBe('shut')
  })

  it('the window opens by the check on a bid beside her, and at the seal on every other', () => {
    expect(fixturesWindowOpen('checked', false)).toBe(true)
    expect(fixturesWindowOpen('shut', true)).toBe(false)
    expect(fixturesWindowOpen('open', true)).toBe(false)
    expect(fixturesWindowOpen('none', true)).toBe(true)
    expect(fixturesWindowOpen('none', false)).toBe(false)
  })
})

describe('the tally', () => {
  const rows = [row({ id: 'a', check_answer: 'right' }), row({ id: 'b', check_answer: 'wrong_count', check_count: 9 }), row({ id: 'c', check_answer: 'set_aside', set_aside_reason: 'by_others' }), row({ id: 'd' })]

  it('counts each answer and knows when every row has one', () => {
    expect(checkTally(rows)).toEqual({ rows: 4, answered: 3, right: 1, fixed: 1, setAside: 1, all: false })
    expect(checkTally(rows.slice(0, 3)).all).toBe(true)
    expect(checkTally([]).all).toBe(true)
  })

  it('reads an answer off the list as no answer', () => {
    expect(checkAnswerOf({ check_answer: 'maybe' })).toBeNull()
    expect(checkAnswerOf({ check_answer: null })).toBeNull()
    expect(checkReasonOf({ set_aside_reason: 'wrong_count' })).toBeNull()
    expect(checkReasonOf({ set_aside_reason: 'existing' })).toBe('existing')
  })

  it('the bar is the share answered and the score is the share right as written', () => {
    expect(checkPercent(checkTally(rows))).toBe(75)
    expect(checkScorePercent(checkTally(rows.slice(0, 3)))).toBe(33)
    expect(checkPercent(checkTally([]))).toBe(100)
    expect(checkScorePercent(checkTally([]))).toBe(0)
  })

  it('takes every row she called right or fixed that is not in her count yet', () => {
    expect(checkTakeIds(rows)).toEqual(['a', 'b'])
    expect(checkTakeIds([row({ id: 'a', check_answer: 'right', taken_at: '2026-12-07T15:05:00Z', count_row_id: 'c1' }), row({ id: 'b', check_answer: 'wrong_count' })])).toEqual(['b'])
    expect(checkTakenCount([row({ id: 'a', check_answer: 'right', taken_at: '2026-12-07T15:05:00Z', count_row_id: 'c1' }), row({ id: 'b', check_answer: 'wrong_count' })])).toBe(1)
  })
})

describe('the words', () => {
  it('every sentence is plain', () => {
    const t = checkTally([row({ check_answer: 'right' }), row({ id: 'b' })])
    const all = checkTally([row({ check_answer: 'right' })])
    const sentences = [
      CHECK_BLIND_WORDS,
      CHECK_MISSED_WAIT_WORDS,
      CHECK_MISSED_WORDS,
      checkFoundWords(1),
      checkFoundWords(8),
      checkCostWords(1),
      checkCostWords(8),
      checkProgressWords(t),
      checkProgressWords(all),
      checkScoreWords(all),
      checkTakenWords(7),
      'That fixture is in your count already, so its answer stands.',
      'Type the right count.',
      'That is the robot’s count. Press Right.',
      'Pick the reason it is set aside.',
      'Name the fixture the robot missed.',
      'That name is too long. Keep it under 300 letters.',
      'Type how many the robot missed.',
    ]
    for (const s of sentences) expect({ s, fails: plainWordsFailures(plainSentence(s)) }).toEqual({ s, fails: [] })
  })

  it('says what she gets and what it costs', () => {
    expect(plainSentence(checkFoundWords(8))).toBe('8 fixtures found.')
    expect(plainSentence(checkFoundWords(1))).toBe('1 fixture found.')
    expect(plainSentence(checkCostWords(8))).toBe('You see them by checking them. About 3 minutes.')
    expect(plainSentence(checkCostWords(2))).toBe('You see them by checking them. About 1 minute.')
    expect(checkMinutes(90)).toBe(30)
    expect(checkMinutes(0)).toBe(1)
  })

  it('counts the answers under the bar', () => {
    expect(plainSentence(checkProgressWords({ rows: 8, answered: 3, right: 2, fixed: 1, setAside: 0, all: false }))).toBe('3 of 8 lines answered. The robot’s fixtures open when all are.')
    expect(plainSentence(checkProgressWords({ rows: 8, answered: 8, right: 5, fixed: 2, setAside: 1, all: true }))).toBe('Every line answered. 5 right, 2 fixed, 1 set aside.')
    expect(plainSentence(checkScoreWords({ rows: 8, answered: 8, right: 5, fixed: 2, setAside: 1, all: true }))).toBe('The robot had 63% of its lines right, as it wrote them.')
  })

  it('the press names its count, and is plain at zero', () => {
    expect(checkTakeLabel(7)).toBe('Take 7 into my count')
    expect(checkTakeLabel(1)).toBe('Take 1 into my count')
    expect(checkTakeLabel(0)).toBe('Take into my count')
    expect(plainSentence(checkTakenWords(7))).toBe('7 taken into your count.')
  })

  it('prints a count and its sheets as the table does', () => {
    expect(countWords(14)).toBe('14')
    expect(countWords('2.50')).toBe('2.5')
    expect(countWords(null)).toBe('0')
    expect(checkSheetsWords({ per_sheet: [{ sheet: 'P-201', page: 14, count: 3 }, { sheet: 'P-202', page: 15, count: 2 }, { sheet: 'P-201', page: 16, count: 1 }] })).toBe('P-201, P-202')
    expect(checkSheetsWords({ per_sheet: [{ page: 3, count: 1 }] })).toBe('page 3')
    expect(checkSheetsWords({ per_sheet: null })).toBe('')
    expect(plainSentence(missedRowWords({ id: 'm', name: 'Hose bibb, east wall', count: '1.00' }))).toBe('Hose bibb, east wall · 1')
  })

  it('a reason reads in the words the window uses, and wrong count is not one', () => {
    expect(CHECK_SET_ASIDE_REASONS).not.toContain('wrong_count')
    expect(CHECK_SET_ASIDE_REASONS.map(checkReasonWords)).toEqual(['by others', 'existing', 'alternate', 'not sure', 'other'])
  })

  it('reads only what the check shows of a row', () => {
    expect(CHECK_ROW_COLUMNS).not.toMatch(/price|backing|remark|confidence/)
  })
})

describe('what an answer needs', () => {
  it('a wrong count needs the right one, and not the robot’s own', () => {
    expect(checkAnswerRefusal(row({}), 'wrong_count', '', null)).toBe('Type the right count.')
    expect(checkAnswerRefusal(row({}), 'wrong_count', '-1', null)).toBe('Type the right count.')
    expect(checkAnswerRefusal(row({}), 'wrong_count', '14', null)).toBe('That is the robot’s count. Press Right.')
    expect(checkAnswerRefusal(row({ count: '14.00' }), 'wrong_count', 14, null)).toBe('That is the robot’s count. Press Right.')
    expect(checkAnswerRefusal(row({}), 'wrong_count', '12', null)).toBeNull()
  })

  it('set aside needs its reason, from the list', () => {
    expect(checkAnswerRefusal(row({}), 'set_aside', null, null)).toBe('Pick the reason it is set aside.')
    expect(checkAnswerRefusal(row({}), 'set_aside', null, 'wrong_count')).toBe('Pick the reason it is set aside.')
    expect(checkAnswerRefusal(row({}), 'set_aside', null, 'by_others')).toBeNull()
    expect(checkAnswerRefusal(row({}), 'right', null, null)).toBeNull()
  })

  it('an answer stands once the fixture is in her count', () => {
    expect(checkAnswerRefusal(row({ taken_at: '2026-12-07T15:05:00Z', count_row_id: 'c1' }), 'right', null, null)).toBe('That fixture is in your count already, so its answer stands.')
  })

  it('a missed row needs a name and a count', () => {
    expect(missedRowRefusal('  ', '1')).toBe('Name the fixture the robot missed.')
    expect(missedRowRefusal('Hose bibb', '')).toBe('Type how many the robot missed.')
    expect(missedRowRefusal('Hose bibb', '-2')).toBe('Type how many the robot missed.')
    expect(missedRowRefusal('x'.repeat(301), '1')).toBe('That name is too long. Keep it under 300 letters.')
    expect(missedRowRefusal('Hose bibb', '1')).toBeNull()
  })
})
