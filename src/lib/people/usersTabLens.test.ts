import { describe, expect, it } from 'vitest'
import { lensForcesNoLoginOpen, lensSignInLabel, parseUsersTabLens, resolveUsersTabLens, usersTabLensesFor } from './usersTabLens'

describe('Users tab lenses', () => {
  it('parses the URL param and falls back to contact for anything else', () => {
    expect(parseUsersTabLens('pay')).toBe('pay')
    expect(parseUsersTabLens('account')).toBe('account')
    expect(parseUsersTabLens('wages')).toBe('contact')
    expect(parseUsersTabLens(null)).toBe('contact')
  })

  it('the pay lens is for pay viewers, on a phone too; the wide account lens stays at a desk', () => {
    expect(usersTabLensesFor({ canAccessPay: true, narrowViewport: false })).toEqual(['contact', 'account', 'pay'])
    expect(usersTabLensesFor({ canAccessPay: false, narrowViewport: false })).toEqual(['contact', 'account'])
    expect(usersTabLensesFor({ canAccessPay: true, narrowViewport: true })).toEqual(['contact', 'pay'])
    expect(usersTabLensesFor({ canAccessPay: false, narrowViewport: true })).toEqual(['contact'])
    expect(resolveUsersTabLens('pay', { canAccessPay: true, narrowViewport: true })).toBe('pay')
    expect(resolveUsersTabLens('pay', { canAccessPay: false, narrowViewport: true })).toBe('contact')
    expect(resolveUsersTabLens('account', { canAccessPay: true, narrowViewport: true })).toBe('contact')
  })

  it('a lens the viewer may not use resolves to contact, never a blank roster', () => {
    expect(resolveUsersTabLens('pay', { canAccessPay: false, narrowViewport: false })).toBe('contact')
    expect(resolveUsersTabLens('pay', { canAccessPay: true, narrowViewport: false })).toBe('pay')
    expect(resolveUsersTabLens('account', { canAccessPay: false, narrowViewport: true })).toBe('contact')
  })

  it('the sites lens is a dev\'s alone, and never on a phone', () => {
    expect(parseUsersTabLens('sites')).toBe('sites')
    expect(usersTabLensesFor({ canAccessPay: true, narrowViewport: false, isDev: true })).toEqual(['contact', 'account', 'pay', 'sites'])
    expect(usersTabLensesFor({ canAccessPay: false, narrowViewport: false, isDev: true })).toEqual(['contact', 'account', 'sites'])
    expect(usersTabLensesFor({ canAccessPay: true, narrowViewport: true, isDev: true })).toEqual(['contact', 'pay'])
    expect(resolveUsersTabLens('sites', { canAccessPay: true, narrowViewport: false, isDev: true })).toBe('sites')
    expect(resolveUsersTabLens('sites', { canAccessPay: true, narrowViewport: false, isDev: false })).toBe('contact')
    expect(resolveUsersTabLens('sites', { canAccessPay: true, narrowViewport: false })).toBe('contact')
    expect(lensForcesNoLoginOpen('sites')).toBe(false)
  })

  it('the pay lens keeps the no-login fold open so every pay-config person shows', () => {
    expect(lensForcesNoLoginOpen('pay')).toBe(true)
    expect(lensForcesNoLoginOpen('contact')).toBe(false)
  })

  it('the Sign-in cell drops the words its header already says', () => {
    const now = Date.parse('2026-10-01T18:00:00Z')
    expect(lensSignInLabel('2026-10-01T09:00:00Z', now)).toBe('today')
    expect(lensSignInLabel('2026-09-19T12:00:00Z', now)).toBe('12d ago')
    expect(lensSignInLabel('2026-07-01T12:00:00Z', now)).toBe('3mo ago')
    expect(lensSignInLabel(null, now)).toBe('never')
    expect(lensSignInLabel(undefined, now)).toBe('never')
  })
})
