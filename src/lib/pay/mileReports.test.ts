import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  MILES_A_WEEK_MAX,
  MILE_REPORT_REFUSALS,
  contractorsNotReported,
  isAskedForMiles,
  mileReportOpen,
  mileWeekAsked,
  mileWeekEndOf,
  mileWeekHasStub,
  mileWeekStartOf,
  mileWeeksOfStub,
  milesForStub,
  parseMilesTyped,
  type MileReport,
} from './mileReports'

// December 2026: the 6th is a Sunday, so a pay week runs the 6th to the 12th.
const report = (person_id: string, week_start: string, miles: number, reported_day: string): MileReport => ({ person_id, week_start, miles, reported_day })

describe('the pay week a report is kept under', () => {
  it('starts on its Sunday and ends on its Saturday', () => {
    expect(mileWeekStartOf('2026-12-06')).toBe('2026-12-06')
    expect(mileWeekStartOf('2026-12-10')).toBe('2026-12-06')
    expect(mileWeekStartOf('2026-12-12')).toBe('2026-12-06')
    expect(mileWeekStartOf('2026-12-13')).toBe('2026-12-13')
    expect(mileWeekEndOf('2026-12-06')).toBe('2026-12-12')
  })

  it('crosses a month and a year', () => {
    expect(mileWeekStartOf('2027-01-01')).toBe('2026-12-27')
    expect(mileWeekEndOf('2026-12-27')).toBe('2027-01-02')
  })

  it('answers nothing for a day that is not a day', () => {
    expect(mileWeekStartOf('2026-02-30')).toBeNull()
    expect(mileWeekStartOf('next week')).toBeNull()
    expect(mileWeekAsked('')).toBeNull()
  })

  it('the portal asks for the pay week just ended, from its Sunday through its Saturday', () => {
    expect(mileWeekAsked('2026-12-06')).toEqual({ weekStart: '2026-11-29', weekEnd: '2026-12-05' })
    expect(mileWeekAsked('2026-12-12')).toEqual({ weekStart: '2026-11-29', weekEnd: '2026-12-05' })
    expect(mileWeekAsked('2026-12-13')).toEqual({ weekStart: '2026-12-06', weekEnd: '2026-12-12' })
  })
})

describe('the miles a contractor types', () => {
  it('takes whole miles, with a comma or spaces around them', () => {
    expect(parseMilesTyped('212')).toEqual({ ok: true, miles: 212 })
    expect(parseMilesTyped(' 1,204 ')).toEqual({ ok: true, miles: 1204 })
    expect(parseMilesTyped(String(MILES_A_WEEK_MAX))).toEqual({ ok: true, miles: MILES_A_WEEK_MAX })
  })

  it('refuses with the reason, and sends zero to its own press', () => {
    expect(parseMilesTyped('  ')).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.blank })
    expect(parseMilesTyped('21.5')).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.notWhole })
    expect(parseMilesTyped('-4')).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.notWhole })
    expect(parseMilesTyped('about 200')).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.notWhole })
    expect(parseMilesTyped('0')).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.zero })
    expect(parseMilesTyped('10000')).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.tooMany })
  })

  it('the table holds the same most miles', () => {
    const sql = readFileSync('supabase/migrations/20261210204100_contractor_mile_reports.sql', 'utf8')
    expect(sql).toContain(`miles <= ${MILES_A_WEEK_MAX}`)
  })
})

describe('the weeks a stub prints', () => {
  it('a week’s stub prints that week', () => {
    expect(mileWeeksOfStub({ period_start: '2026-11-29', period_end: '2026-12-05' })).toEqual(['2026-11-29'])
  })

  it('a stub over two weeks prints both', () => {
    expect(mileWeeksOfStub({ period_start: '2026-11-22', period_end: '2026-12-05' })).toEqual(['2026-11-22', '2026-11-29'])
  })

  it('a stub that starts midweek prints the week it ends', () => {
    expect(mileWeeksOfStub({ period_start: '2026-12-02', period_end: '2026-12-05' })).toEqual(['2026-11-29'])
  })

  it('a last stub that ends midweek prints the week its last day sits in', () => {
    expect(mileWeeksOfStub({ period_start: '2026-12-06', period_end: '2026-12-09' })).toEqual(['2026-12-06'])
  })

  it('a stub from midweek to midweek prints the weeks that end inside it, so no week prints twice', () => {
    expect(mileWeeksOfStub({ period_start: '2026-11-25', period_end: '2026-12-09' })).toEqual(['2026-11-22', '2026-11-29'])
  })

  it('a period that runs backward prints none', () => {
    expect(mileWeeksOfStub({ period_start: '2026-12-05', period_end: '2026-11-29' })).toEqual([])
  })
})

describe('whether the portal takes an answer', () => {
  const open = { asked: true, weekStart: '2026-11-29', todayYmd: '2026-12-08', stubs: [] as Array<{ period_start: string; period_end: string }> }

  it('takes one for the week just ended, first or changed, while no stub is made', () => {
    expect(mileReportOpen(open)).toEqual({ ok: true })
    expect(mileReportOpen({ ...open, stubs: [{ period_start: '2026-11-22', period_end: '2026-11-28' }] })).toEqual({ ok: true })
  })

  it('refuses once that week’s stub is made', () => {
    const stubs = [{ period_start: '2026-11-29', period_end: '2026-12-05' }]
    expect(mileWeekHasStub('2026-11-29', stubs)).toBe(true)
    expect(mileReportOpen({ ...open, stubs })).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.changed })
  })

  it('refuses another week, and a person who is not asked', () => {
    expect(mileReportOpen({ ...open, weekStart: '2026-12-06' })).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.wrongWeek })
    expect(mileReportOpen({ ...open, weekStart: '2026-11-22' })).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.wrongWeek })
    expect(mileReportOpen({ ...open, asked: false })).toEqual({ ok: false, reason: MILE_REPORT_REFUSALS.notAsked })
  })
})

describe('who is asked', () => {
  it('a sub on the pay roster who has not left', () => {
    expect(isAskedForMiles({ kind: 'sub', archived_at: null }, true)).toBe(true)
  })

  it('not a sub paid by the job, an employee, or a sub who left', () => {
    expect(isAskedForMiles({ kind: 'sub', archived_at: null }, false)).toBe(false)
    expect(isAskedForMiles({ kind: 'employee', archived_at: null }, true)).toBe(false)
    expect(isAskedForMiles({ kind: 'sub', archived_at: '2026-08-01T00:00:00Z' }, true)).toBe(false)
    expect(isAskedForMiles(null, true)).toBe(false)
  })
})

describe('the miles a stub prints', () => {
  const week = { period_start: '2026-11-29', period_end: '2026-12-05' }

  it('says nobody answered when there is no report for its week', () => {
    expect(milesForStub([], week)).toEqual({ state: 'none-reported' })
    expect(milesForStub([report('p1', '2026-11-22', 180, '2026-11-29')], week)).toEqual({ state: 'none-reported' })
  })

  it('prints the week’s miles and the day they were reported', () => {
    expect(milesForStub([report('p1', '2026-11-29', 212, '2026-12-06')], week)).toEqual({ state: 'reported', miles: 212, reportedDay: '2026-12-06', weeks: 1, weeksNotReported: 0 })
  })

  it('zero is an answer, not a missing one', () => {
    expect(milesForStub([report('p1', '2026-11-29', 0, '2026-12-07')], week)).toEqual({ state: 'reported', miles: 0, reportedDay: '2026-12-07', weeks: 1, weeksNotReported: 0 })
  })

  it('a stub over two weeks adds them, keeps the later day, and counts a week nobody answered for', () => {
    const two = { period_start: '2026-11-22', period_end: '2026-12-05' }
    const both = [report('p1', '2026-11-22', 180, '2026-11-30'), report('p1', '2026-11-29', 212, '2026-12-06')]
    expect(milesForStub(both, two)).toEqual({ state: 'reported', miles: 392, reportedDay: '2026-12-06', weeks: 2, weeksNotReported: 0 })
    expect(milesForStub(both.slice(0, 1), two)).toEqual({ state: 'reported', miles: 180, reportedDay: '2026-11-30', weeks: 2, weeksNotReported: 1 })
  })
})

describe('who has not reported', () => {
  it('lists the asked contractors with no answer for the week, in the order given', () => {
    const asked = [{ person_id: 'p1' }, { person_id: 'p2' }, { person_id: 'p3' }]
    const reports = [report('p2', '2026-11-29', 0, '2026-12-06'), report('p1', '2026-11-22', 90, '2026-11-29')]
    expect(contractorsNotReported(asked, reports, '2026-11-29')).toEqual([{ person_id: 'p1' }, { person_id: 'p3' }])
    expect(contractorsNotReported(asked, reports, '2026-12-06')).toEqual(asked)
  })
})
