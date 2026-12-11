import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import { turns, type StripLine } from '../messages/weekStrip'
import {
  askedAgoWords,
  BEFORE_DAYS,
  FEWEST_TO_SAY,
  kindReading,
  middle,
  middleWaitWords,
  NOW_DAYS,
  oldestWaitingWords,
  questionsFromTurns,
  questionWaits,
  waitChange,
  waitChangeWords,
  waitingNow,
  waitingNowWords,
  waitMs,
  waitWindows,
  wholeQuestions,
  type Question,
} from './questionWaits'

// Now: Wed Oct 21, 10:00 AM by the company's clock. The window now is Sep 22 to Oct 21, the one before Jun 24 to Sep 21.
const NOW = new Date('2026-10-21T15:00:00Z')
const NOW_MS = NOW.getTime()
const at = (iso: string) => Date.parse(iso)
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const win = waitWindows(NOW)

/** A question of a kind, asked on a day at noon UTC and answered after `waited` ms. Null: it still waits. */
const q = (kind: string, day: string, waited: number | null): Question => {
  const askedMs = at(`${day}T12:00:00Z`)
  return { kind, askedMs, answeredMs: waited === null ? null : askedMs + waited }
}
/** `n` questions of a kind asked on one day, each with its wait. */
const many = (kind: string, day: string, waits: readonly (number | null)[]) => waits.map((w) => q(kind, day, w))

describe('how long a question waited (punch list #493, PR 1)', () => {
  it('cuts the last 30 days and the 90 before them at the company day', () => {
    expect(NOW_DAYS).toBe(30)
    expect(BEFORE_DAYS).toBe(90)
    expect(new Date(win.now.fromMs).toISOString()).toBe('2026-09-22T05:00:00.000Z')
    expect(new Date(win.now.toMs).toISOString()).toBe('2026-10-22T05:00:00.000Z')
    expect(new Date(win.before.fromMs).toISOString()).toBe('2026-06-24T05:00:00.000Z')
    expect(win.before.toMs).toBe(win.now.fromMs)
  })

  it('the middle is the one in the middle, or halfway between the two', () => {
    expect(middle([])).toBeNull()
    expect(middle([7])).toBe(7)
    expect(middle([9, 1, 5])).toBe(5)
    expect(middle([1, 3, 5, 100])).toBe(4)
  })

  it('one forgotten question does not move the middle', () => {
    const calm = many('rfi', '2026-10-10', [1 * DAY, 2 * DAY, 2 * DAY, 2 * DAY, 3 * DAY])
    const withOneForgotten = [...calm.slice(0, 4), q('rfi', '2026-10-10', 60 * DAY)]
    expect(kindReading(calm, 'rfi', win, NOW_MS).now.middleMs).toBe(2 * DAY)
    expect(kindReading(withOneForgotten, 'rfi', win, NOW_MS).now.middleMs).toBe(2 * DAY)
  })

  it('a question still waiting counts at its wait so far', () => {
    const asked = q('rfi', '2026-10-20', null)
    expect(waitMs(asked, NOW_MS)).toBe(NOW_MS - asked.askedMs)
    expect(waitMs(q('rfi', '2026-10-20', 2 * HOUR), NOW_MS)).toBe(2 * HOUR)
    // An answer stamped before its question is no wait, never a negative one.
    expect(waitMs({ kind: 'rfi', askedMs: 1000, answeredMs: 400 }, NOW_MS)).toBe(0)
  })

  it('a question is read in the window it was asked in, each kind alone', () => {
    const rows = [
      ...many('rfi', '2026-10-05', [1 * DAY, 2 * DAY, 3 * DAY]),
      ...many('rfi', '2026-08-05', [4 * DAY, 6 * DAY]),
      ...many('message', '2026-10-05', [10 * MIN]),
      // Asked before either window: in neither.
      q('rfi', '2026-05-01', 9 * DAY),
    ]
    const rfi = kindReading(rows, 'rfi', win, NOW_MS)
    expect(rfi.now).toEqual({ count: 3, middleMs: 2 * DAY })
    expect(rfi.before).toEqual({ count: 2, middleMs: 5 * DAY })
    const message = kindReading(rows, 'message', win, NOW_MS)
    expect(message.now).toEqual({ count: 1, middleMs: 10 * MIN })
    expect(message.before).toEqual({ count: 0, middleMs: null })
  })

  it('says the change as a percent of the window before', () => {
    const five = (ms: number) => ({ count: FEWEST_TO_SAY, middleMs: ms })
    expect(waitChange(five(22 * MIN), five(48 * MIN))).toEqual({ kind: 'shorter', percent: 54 })
    expect(waitChange(five(1 * HOUR), five(3 * HOUR))).toEqual({ kind: 'shorter', percent: 67 })
    expect(waitChange(five(6 * HOUR), five(5 * HOUR))).toEqual({ kind: 'longer', percent: 20 })
    expect(waitChange(five(5 * HOUR), five(2 * HOUR))).toEqual({ kind: 'longer', percent: 150 })
  })

  it('a small change reads as the same', () => {
    const five = (ms: number) => ({ count: FEWEST_TO_SAY, middleMs: ms })
    expect(waitChange(five(2 * DAY), five(2 * DAY))).toEqual({ kind: 'same' })
    expect(waitChange(five(109 * MIN), five(100 * MIN))).toEqual({ kind: 'same' })
    expect(waitChange(five(91 * MIN), five(100 * MIN))).toEqual({ kind: 'same' })
    expect(waitChange(five(110 * MIN), five(100 * MIN))).toEqual({ kind: 'longer', percent: 10 })
    expect(waitChange(five(90 * MIN), five(100 * MIN))).toEqual({ kind: 'shorter', percent: 10 })
  })

  it('too few questions in either window say no change', () => {
    const of = (count: number, ms: number | null) => ({ count, middleMs: ms })
    expect(waitChange(of(FEWEST_TO_SAY - 1, HOUR), of(40, 3 * HOUR))).toEqual({ kind: 'too_few' })
    expect(waitChange(of(40, HOUR), of(FEWEST_TO_SAY - 1, 3 * HOUR))).toEqual({ kind: 'too_few' })
    expect(waitChange(of(0, null), of(0, null))).toEqual({ kind: 'too_few' })
  })

  it('an earlier middle of no wait at all has no percent to be longer by', () => {
    const five = (ms: number) => ({ count: FEWEST_TO_SAY, middleMs: ms })
    expect(waitChange(five(0), five(0))).toEqual({ kind: 'same' })
    expect(waitChange(five(DAY), five(0))).toEqual({ kind: 'longer', percent: null })
  })

  it('writes the change and the middle in plain words', () => {
    expect(waitChangeWords({ kind: 'shorter', percent: 54 })).toBe('54% shorter')
    expect(waitChangeWords({ kind: 'longer', percent: 20 })).toBe('20% longer')
    expect(waitChangeWords({ kind: 'longer', percent: null })).toBe('longer')
    expect(waitChangeWords({ kind: 'same' })).toBe('the same')
    expect(waitChangeWords({ kind: 'too_few' })).toBe('too few to say')
    expect(middleWaitWords(48 * MIN)).toBe('48 min')
    expect(middleWaitWords(3 * HOUR)).toBe('3 h')
    expect(middleWaitWords(2 * DAY + 4 * HOUR)).toBe('2 d 4 h')
    expect(middleWaitWords(null)).toBe('—')
  })

  it('drops a row with no kind or no real time asked, and reads a broken answer as none yet', () => {
    const rows: Question[] = [
      { kind: 'rfi', askedMs: Number.NaN, answeredMs: null },
      { kind: '', askedMs: 5, answeredMs: 9 },
      { kind: 'rfi', askedMs: 5, answeredMs: Number.NaN },
      { kind: 'rfi', askedMs: 5, answeredMs: 9 },
    ]
    expect(wholeQuestions(rows)).toEqual([
      { kind: 'rfi', askedMs: 5, answeredMs: null },
      { kind: 'rfi', askedMs: 5, answeredMs: 9 },
    ])
  })

  it('what waits now is every question with no answer, oldest first, however old', () => {
    const old = q('rfi', '2026-03-01', null)
    const rows = [q('message', '2026-10-21', null), q('rfi', '2026-10-18', null), q('rfi', '2026-10-19', DAY), old]
    expect(waitingNow(rows)).toEqual([old, rows[1], rows[0]])
  })

  it('the whole reading keeps the kinds in the order asked for, a kind with no question included', () => {
    const rows = [
      ...many('waiting_request', '2026-10-06', [20 * MIN, 22 * MIN, 22 * MIN, 25 * MIN, 30 * MIN]),
      ...many('waiting_request', '2026-08-06', [40 * MIN, 48 * MIN, 48 * MIN, 50 * MIN, 55 * MIN]),
      { ...q('rfi', '2026-10-18', null), where: 'ZZ Test Lofts' },
      // A kind nobody asked for still counts among what waits now.
      q('visitor', '2026-10-20', null),
    ]
    const reading = questionWaits(rows, ['waiting_request', 'late_notice', 'rfi'], NOW)
    expect(reading.windows).toEqual(win)
    expect(reading.kinds.map((k) => k.kind)).toEqual(['waiting_request', 'late_notice', 'rfi'])
    expect(reading.kinds[0]).toEqual({ kind: 'waiting_request', now: { count: 5, middleMs: 22 * MIN }, before: { count: 5, middleMs: 48 * MIN }, change: { kind: 'shorter', percent: 54 } })
    expect(reading.kinds[1]).toEqual({ kind: 'late_notice', now: { count: 0, middleMs: null }, before: { count: 0, middleMs: null }, change: { kind: 'too_few' } })
    expect(reading.kinds[2]?.change).toEqual({ kind: 'too_few' })
    // The row comes back whole, so a screen keeps whatever else it carries.
    expect(reading.waiting.map((w) => w.kind)).toEqual(['rfi', 'visitor'])
    expect(reading.waiting[0]).toHaveProperty('where', 'ZZ Test Lofts')
  })

  it('a turn of Messages is a question: asked at their first line, answered at our first real reply', () => {
    let n = 0
    const line = (set: Partial<StripLine> & Pick<StripLine, 'direction' | 'atMs'>): StripLine => ({ id: `l${++n}`, contactId: 'c1', kind: 'customer', channel: 'text', who: set.direction === 'in' ? 'Dana' : 'Rosa', ...set })
    const ts = turns([
      line({ direction: 'in', atMs: at('2026-10-20T14:00:00Z') }),
      line({ direction: 'in', atMs: at('2026-10-20T14:05:00Z') }),
      line({ direction: 'out', atMs: at('2026-10-20T14:40:00Z') }),
      line({ direction: 'in', atMs: at('2026-10-21T13:00:00Z') }),
    ])
    expect(questionsFromTurns(ts, 'message')).toEqual([
      { kind: 'message', askedMs: at('2026-10-20T14:00:00Z'), answeredMs: at('2026-10-20T14:40:00Z') },
      { kind: 'message', askedMs: at('2026-10-21T13:00:00Z'), answeredMs: null },
    ])
  })

  it('the first lines mark their values', () => {
    expect(plainSentence(waitingNowWords(6))).toBe('6 are waiting now.')
    expect(plainSentence(waitingNowWords(1))).toBe('1 is waiting now.')
    expect(waitingNowWords(0)).toBe('Nothing is waiting now.')
    expect(sentenceParts(waitingNowWords(6))[0]).toEqual({ kind: 'count', text: '6' })
    const oldest = oldestWaitingWords('an RFI', NOW_MS - 3 * DAY - 2 * HOUR, NOW_MS)
    expect(plainSentence(oldest)).toBe('The oldest is an RFI, asked 3 days ago.')
    expect(sentenceParts(oldest).filter((p) => typeof p !== 'string')).toEqual([
      { kind: 'kind', text: 'an RFI' },
      { kind: 'asked', text: '3 days ago' },
    ])
  })

  it('says how long ago in whole minutes, hours or days', () => {
    expect(askedAgoWords(NOW_MS - 20_000, NOW_MS)).toBe('just now')
    expect(askedAgoWords(NOW_MS - MIN, NOW_MS)).toBe('1 minute ago')
    expect(askedAgoWords(NOW_MS - 59 * MIN, NOW_MS)).toBe('59 minutes ago')
    expect(askedAgoWords(NOW_MS - HOUR, NOW_MS)).toBe('1 hour ago')
    expect(askedAgoWords(NOW_MS - 23 * HOUR, NOW_MS)).toBe('23 hours ago')
    expect(askedAgoWords(NOW_MS - DAY, NOW_MS)).toBe('1 day ago')
    expect(askedAgoWords(NOW_MS + HOUR, NOW_MS)).toBe('just now')
  })
})
