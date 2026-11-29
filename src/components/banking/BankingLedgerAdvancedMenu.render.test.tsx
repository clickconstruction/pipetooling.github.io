// @vitest-environment jsdom
/**
 * The Ledger's Advanced menu (finding 471): Refresh from Mercury is drawn only for whoever may press it. The bank
 * sync admits a dev alone, so the page hands the press to a dev and to nobody else.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { BankingLedgerAdvancedMenu } from './BankingLedgerAdvancedMenu'

afterEach(cleanup)

const base = { menuOpen: true, onMenuOpenChange: () => {}, syncing: false, loading: false, onReloadTable: () => {} }

describe('BankingLedgerAdvancedMenu', () => {
  it('with the press handed in, Refresh from Mercury is drawn and pressed', () => {
    const refresh = vi.fn()
    render(<BankingLedgerAdvancedMenu {...base} onRefreshFromMercury={refresh} />)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Refresh from Mercury' }))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('with none handed in, the menu draws no Refresh from Mercury and still offers the rest', () => {
    render(<BankingLedgerAdvancedMenu {...base} />)
    expect(screen.queryByRole('menuitem', { name: 'Refresh from Mercury' })).toBeNull()
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(0)
  })
})
