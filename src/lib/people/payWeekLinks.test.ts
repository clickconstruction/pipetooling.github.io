import { describe, expect, it } from 'vitest'
import {
  TALLY_PAYROLL_HREF,
  canMarkTallyPayroll,
  draftPayrollAllGenerated,
  draftPayrollPressWeek,
  draftPayrollPressWords,
  foldHoursApproved,
  hoursApprovedChipCopy,
  hoursApprovedLandsOnStops,
} from './payWeekLinks'
import { previousCompletePayWeek } from '../payWeekAnchor'

describe('canMarkTallyPayroll (T5-03)', () => {
  it('admits dev and every pay-access role, nobody else', () => {
    expect(canMarkTallyPayroll({ isDev: true, canAccessPay: false })).toBe(true)
    expect(canMarkTallyPayroll({ isDev: false, canAccessPay: true })).toBe(true)
    expect(canMarkTallyPayroll({ isDev: false, canAccessPay: false })).toBe(false)
  })
})

describe('hours-approved nudge', () => {
  const now = new Date('2026-09-06T12:00:00-05:00')
  it('starts from the last complete pay week and adds counts', () => {
    const a = foldHoursApproved(null, 4, now)
    expect(a.count).toBe(4)
    expect(a.week).toEqual(previousCompletePayWeek(now))
    const b = foldHoursApproved(a, 2, now)
    expect(b.count).toBe(6)
    expect(b.week).toEqual(a.week)
  })
  it('an uncounted approval keeps the count it had (null when nothing counted yet)', () => {
    expect(foldHoursApproved(null, null, now).count).toBeNull()
    expect(foldHoursApproved(foldHoursApproved(null, 3, now), null, now).count).toBe(3)
  })
  it('writes the chip copy with the week label', () => {
    const n = foldHoursApproved(null, 1, now)
    const copy = hoursApprovedChipCopy(n)
    expect(copy.lead).toBe('1 session approved')
    expect(copy.action.startsWith('Draft payroll for ')).toBe(true)
    expect(copy.action.endsWith(' →')).toBe(true)
    expect(hoursApprovedChipCopy({ count: null, week: n.week }).lead).toBe('Hours approved')
    expect(hoursApprovedChipCopy({ count: 6, week: n.week }).lead).toBe('6 sessions approved')
  })
  it('names the pay week where the press lands on the stops', () => {
    const week = previousCompletePayWeek(new Date('2026-12-27T10:30:00-06:00'))
    expect(hoursApprovedChipCopy({ count: 2, week, stops: true })).toEqual({ lead: '2 sessions approved', action: 'Pay week Dec 20–26 →' })
    expect(hoursApprovedChipCopy({ count: 2, week, stops: false }).action).toBe('Draft payroll for Dec 20–26 →')
    expect(hoursApprovedChipCopy({ count: 2, week }).action).toBe('Draft payroll for Dec 20–26 →')
  })
  it('lands on the stops on a phone with pay access, and on the window everywhere else', () => {
    expect(hoursApprovedLandsOnStops({ phone: true, canAccessPay: true })).toBe(true)
    expect(hoursApprovedLandsOnStops({ phone: false, canAccessPay: true })).toBe(false)
    expect(hoursApprovedLandsOnStops({ phone: true, canAccessPay: false })).toBe(false)
  })
  it('keeps the week and the count through another approval, whatever the landing', () => {
    const week = previousCompletePayWeek(now)
    expect(foldHoursApproved({ count: 1, week, stops: true }, 2, now)).toEqual({ count: 3, week })
  })
})

describe('draft payroll → tally pointer', () => {
  it('shows only when every person with hours has a report and at least one exists', () => {
    expect(draftPayrollAllGenerated({ peopleCount: 5, missingCount: 0, stubsInPeriod: 5 })).toBe(true)
    expect(draftPayrollAllGenerated({ peopleCount: 5, missingCount: 2, stubsInPeriod: 3 })).toBe(false)
    expect(draftPayrollAllGenerated({ peopleCount: 5, missingCount: 0, stubsInPeriod: 0 })).toBe(false)
    expect(draftPayrollAllGenerated({ peopleCount: 0, missingCount: 0, stubsInPeriod: 0 })).toBe(false)
  })
  it('lands on the Tally transactions view', () => {
    expect(TALLY_PAYROLL_HREF).toBe('/tally?tab=transactions')
  })
})

describe("Pay run's Draft payroll press", () => {
  it('names the last full Sun–Sat week, the one its window opens on', () => {
    expect(draftPayrollPressWords(new Date('2026-12-17T18:00:00Z'))).toBe('Draft payroll Dec 6–12')
    expect(draftPayrollPressWeek(new Date('2026-12-17T18:00:00Z'))).toBe('Dec 6–12')
  })

  it('moves on when the new week starts, not before', () => {
    expect(draftPayrollPressWeek(new Date('2026-12-20T03:00:00Z'))).toBe('Dec 6–12')
    expect(draftPayrollPressWeek(new Date('2026-12-20T18:00:00Z'))).toBe('Dec 13–19')
  })
})
