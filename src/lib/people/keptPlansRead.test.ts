/**
 * What *Waiting on you* asks the table for (punch list #315): the stale read's start, and the count of waiting plans
 * a capped read left behind, with its line.
 */
import { describe, expect, it } from 'vitest'
import { KEPT_PLANS_STALE_READ_DAYS, KEPT_PLANS_WAITING_CAP, keptPlansNotListed, keptPlansNotListedWords, keptPlansStaleSinceIso } from './keptPlansRead'
import { keptPlansToShow } from './keptPlans'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'

describe('keptPlansRead · what Waiting on you reads (punch list #315)', () => {
  it('starts the stale read nine days back, two more than the week the list shows', () => {
    expect(KEPT_PLANS_STALE_READ_DAYS).toBe(9)
    expect(keptPlansStaleSinceIso(Date.parse('2026-11-12T20:00:00.000Z'))).toBe('2026-11-03T20:00:00.000Z')
  })

  it('reads every stale plan the list would show, in the last minute of a day and across the week the clocks go back', () => {
    // The clocks went back on Nov 1, 2026. Each case: now, and the first instant of the app's day seven days back.
    const cases: Array<[now: string, edge: string]> = [
      ['2026-11-12T20:00:00.000Z', '2026-11-05T06:00:00.000Z'],
      // 11:59 pm on Nov 7, a day 25 hours after the change: the edge is the first minute of Oct 31, on summer time.
      ['2026-11-08T05:59:00.000Z', '2026-10-31T05:00:00.000Z'],
    ]
    for (const [now, edge] of cases) {
      const todayYmd = calendarYmdInAppTzFromIso(now)
      const shown = keptPlansToShow([{ id: 'k', state: 'stale', kept_at: '2026-10-20T16:00:00.000Z', decided_at: edge }], todayYmd, calendarYmdInAppTzFromIso)
      expect(shown.stale.length, now).toBe(1)
      expect(edge >= keptPlansStaleSinceIso(Date.parse(now)), now).toBe(true)
      // A minute earlier is the eighth day back, which the list does not show.
      const before = new Date(Date.parse(edge) - 60_000).toISOString()
      expect(keptPlansToShow([{ id: 'k', state: 'stale', kept_at: '2026-10-20T16:00:00.000Z', decided_at: before }], todayYmd, calendarYmdInAppTzFromIso).stale.length, now).toBe(0)
    }
  })

  it('counts what a capped read left behind, and nothing when the count is missing or no larger', () => {
    expect(keptPlansNotListed(KEPT_PLANS_WAITING_CAP, 237)).toBe(37)
    expect(keptPlansNotListed(3, 3)).toBe(0)
    expect(keptPlansNotListed(3, 2)).toBe(0)
    expect(keptPlansNotListed(3, null)).toBe(0)
    expect(keptPlansNotListed(3, undefined)).toBe(0)
    expect(keptPlansNotListed(3, Number.NaN)).toBe(0)
  })

  it('says the line only when plans were left behind', () => {
    expect(keptPlansNotListedWords(0)).toBeNull()
    expect(keptPlansNotListedWords(1)).toBe('One newer plan waits and is not listed here.')
    expect(keptPlansNotListedWords(37)).toBe('37 newer plans wait and are not listed here.')
    expect(keptPlansNotListedWords(1200)).toBe('1,200 newer plans wait and are not listed here.')
  })
})
