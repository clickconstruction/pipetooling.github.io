import { describe, expect, it } from 'vitest'
import { expiry, jobLabel, looksLikeCode, jobUrl, type JobRow } from './model'
import { isPathAllowedForRole } from '../layoutRouteAccess'
import { ROLES } from '../userRoles'

describe('Estimator jobs', () => {
  it('keeps the existing office and field doors separate', () => {
    for (const role of ROLES) expect(isPathAllowedForRole(role, '/estimator-jobs', false)).toBe(role === 'estimator')
    expect(isPathAllowedForRole('estimator', '/jobs', false)).toBe(false)
    for (const path of ['/job-mode', '/bids', '/customers', '/messages', '/estimates', '/developments'])
      expect(isPathAllowedForRole('estimator', path, false)).toBe(true)
  })
  it('leaves existing numbers intact and never treats a number as a job ID', () => {
    const row: JobRow = { id: 'a', number: 'C103', active: true, working: false, name: 'Test', customer: null, address: 'A' }
    expect(jobLabel(row)).toBe('C103')
    expect(jobLabel({ ...row, number: '1042' })).toBe('J1042')
    expect(jobUrl('id&job=other')).toBe('/estimator-jobs?job=id%26job%3Dother')
  })
  it('defaults to the next visit inside the seven-day limit, including a month change', () => {
    expect(expiry('2026-12-29', '2027-01-04')).toEqual({ last: '2027-01-04', suggested: '2027-01-04' })
    expect(expiry('2026-12-29', '2027-01-05').suggested).toBe('2026-12-29')
    expect(expiry('2026-12-29', null).suggested).toBe('2026-12-29')
  })
  it('nudges likely access credentials away from shared notes', () => {
    for (const text of ['gate code 123', 'keypad by the steps', '1 2 3 4', 'PIN 12']) expect(looksLikeCode(text)).toBe(true)
    for (const text of ['J1042 needs a follow-up', 'Use the side door.']) expect(looksLikeCode(text)).toBe(false)
  })
})
