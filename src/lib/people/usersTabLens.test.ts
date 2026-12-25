import { describe, expect, it } from 'vitest'
import { accountSignInWords, lensForcesNoLoginOpen, lensSignInLabel, parseUsersTabLens, phoneLensFilter, resolveUsersTabLens, usersTabLensesFor } from './usersTabLens'

describe('Users tab lenses', () => {
  it('parses the URL param and falls back to contact for anything else', () => {
    expect(parseUsersTabLens('pay')).toBe('pay')
    expect(parseUsersTabLens('account')).toBe('account')
    expect(parseUsersTabLens('wages')).toBe('contact')
    expect(parseUsersTabLens(null)).toBe('contact')
  })

  it('the pay lens is for pay viewers and the account lens for everyone, at a desk and on a phone alike', () => {
    expect(usersTabLensesFor({ canAccessPay: true })).toEqual(['contact', 'account', 'pay'])
    expect(usersTabLensesFor({ canAccessPay: false })).toEqual(['contact', 'account'])
    expect(resolveUsersTabLens('pay', { canAccessPay: true })).toBe('pay')
    expect(resolveUsersTabLens('account', { canAccessPay: false })).toBe('account')
  })

  it('a lens the viewer may not use resolves to contact, never a blank roster', () => {
    expect(resolveUsersTabLens('pay', { canAccessPay: false })).toBe('contact')
    expect(resolveUsersTabLens('wages', { canAccessPay: true })).toBe('contact')
  })

  it('the sites lens is a dev\'s alone', () => {
    expect(parseUsersTabLens('sites')).toBe('sites')
    expect(usersTabLensesFor({ canAccessPay: true, isDev: true })).toEqual(['contact', 'account', 'pay', 'sites'])
    expect(usersTabLensesFor({ canAccessPay: false, isDev: true })).toEqual(['contact', 'account', 'sites'])
    expect(resolveUsersTabLens('sites', { canAccessPay: true, isDev: true })).toBe('sites')
    expect(resolveUsersTabLens('sites', { canAccessPay: true, isDev: false })).toBe('contact')
    expect(resolveUsersTabLens('sites', { canAccessPay: true })).toBe('contact')
    expect(lensForcesNoLoginOpen('sites')).toBe(false)
  })

  // Punch list #522: the chips stay on every lens of a phone, and no filter picked in one lens hides a person in another.
  it('on a phone a filter is the lens\'s own, and at a desk it stays across the lenses', () => {
    const picked = { filter: 'field', lens: 'contact' as const }
    expect(phoneLensFilter(picked, 'contact', true, 'all')).toBe('field')
    expect(phoneLensFilter(picked, 'pay', true, 'all')).toBe('all')
    expect(phoneLensFilter(picked, 'account', true, 'all')).toBe('all')
    expect(phoneLensFilter(picked, 'pay', false, 'all')).toBe('field')
    expect(phoneLensFilter({ filter: 'all', lens: null }, 'pay', true, 'all')).toBe('all')
  })

  it('a phone\'s Account row says its sign-in in whole words', () => {
    const now = Date.parse('2026-10-01T18:00:00Z')
    expect(accountSignInWords({ isAccount: true, loginAttachedAt: '2026-01-01T00:00:00Z', lastSignInAt: '2026-09-19T12:00:00Z' }, now)).toBe('signed in 12d ago')
    expect(accountSignInWords({ isAccount: true, loginAttachedAt: '2026-01-01T00:00:00Z', lastSignInAt: null }, now)).toBe('never signed in')
    expect(accountSignInWords({ isAccount: true, loginAttachedAt: null, lastSignInAt: null }, now)).toBe('no login')
    expect(accountSignInWords({ isAccount: false, loginAttachedAt: null, lastSignInAt: undefined }, now)).toBe('no login')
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
