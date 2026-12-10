/**
 * Who approves hours, by role (punch list #504, call 7): a dev and the office do, a master when pay-approved,
 * nobody else.
 */
import { describe, expect, it } from 'vitest'
import { approvesHoursByRole } from './approvesHours'

describe('approvesHoursByRole', () => {
  it('says yes for a dev and the office', () => {
    for (const role of ['dev', 'assistant', 'controller'] as const) expect(approvesHoursByRole(role), role).toBe('yes')
  })

  it('asks the pay approval list for a master', () => {
    expect(approvesHoursByRole('master_technician')).toBe('if_pay_approved')
  })

  it('says no for everyone else, and for nobody signed in', () => {
    for (const role of ['superintendent', 'helpers', 'subcontractor', 'estimator', 'primary'] as const) expect(approvesHoursByRole(role), role).toBe('no')
    expect(approvesHoursByRole(null)).toBe('no')
    expect(approvesHoursByRole(undefined)).toBe('no')
  })
})
