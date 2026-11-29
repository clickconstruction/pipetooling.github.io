import { describe, expect, it } from 'vitest'
import { BANKING_ROLES, canAccessBanking, isStaffBankingRole, canRefreshFromMercury, emptyLedgerWords, NO_ACCOUNT_IDS_WORDS } from './bankingAccess'
import { ROLES } from './userRoles'

describe('canAccessBanking (v2.3305 — controller and above)', () => {
  it('admits dev, master_technician and controller only', () => {
    const allowed = ROLES.filter((r) => canAccessBanking(r))
    expect(allowed.sort()).toEqual([...BANKING_ROLES].sort())
  })

  it('refuses plain assistants — the 2026-09-11 owner call', () => {
    expect(canAccessBanking('assistant')).toBe(false)
  })

  it('refuses field, estimator, primary and superintendent roles, and no role', () => {
    for (const r of ['subcontractor', 'helpers', 'estimator', 'primary', 'superintendent'] as const) {
      expect(canAccessBanking(r), r).toBe(false)
    }
    expect(canAccessBanking(null)).toBe(false)
    expect(canAccessBanking(undefined)).toBe(false)
  })
})

describe('isStaffBankingRole', () => {
  it('is the non-dev slice of the Banking audience', () => {
    for (const r of ROLES) {
      expect(isStaffBankingRole(r), r).toBe(canAccessBanking(r) && r !== 'dev')
    }
  })
})

/**
 * Refresh from Mercury (punch list #188, row 111, finding 471). `sync-mercury-transactions` admits a dev alone, and
 * the page offered the press to the controller in four places since v2.6761 widened the page's own gate. A press the
 * server refuses is offered to nobody.
 */
describe('Refresh from Mercury is a dev’s press', () => {
  it('is offered to a dev and to no other role that opens Banking', () => {
    expect(canRefreshFromMercury('dev')).toBe(true)
    for (const role of ['controller', 'master_technician', 'assistant', null, undefined]) expect(canRefreshFromMercury(role), String(role)).toBe(false)
  })

  it('an empty Ledger offers the press to whoever may press it', () => {
    expect(emptyLedgerWords(true)).toEqual({ main: 'No rows yet.', next: 'Refresh from Mercury', tail: 'pulls them in.' })
  })

  it('and tells anyone else what fills it, with no press', () => {
    expect(emptyLedgerWords(false)).toEqual({ main: 'No rows yet. Mercury’s rows come in by themselves as the bank posts them.', next: '', tail: '' })
  })

  it('the account names window with no press names no press', () => {
    expect(NO_ACCOUNT_IDS_WORDS).toBe('No account IDs yet. They come in with Mercury’s rows.')
    expect(NO_ACCOUNT_IDS_WORDS).not.toContain('Refresh')
  })
})
