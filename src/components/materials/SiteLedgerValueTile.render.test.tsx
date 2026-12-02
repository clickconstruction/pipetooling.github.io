// @vitest-environment jsdom
/**
 * Render smokes for the site screen's Ledger value tile (v2.9127). The figure is Worth times the multiplier. A dev
 * or a controller changes the multiplier where it sits and must say why; everyone else reads it. With no
 * multiplier, or no price on the site, the tile says what is missing and draws no figure. Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import SiteLedgerValueTile from './SiteLedgerValueTile'
import type { SiteMultiplierState } from '../../hooks/useSiteMultiplier'

afterEach(cleanup)

const WHY = 'One third product, one third transport, one third margin.'

function state(over: Partial<SiteMultiplierState> = {}): SiteMultiplierState {
  return {
    current: { id: 'm1', multiplier: 3, why: WHY, byName: 'Dana', at: '2026-11-30T18:00:00Z' },
    available: true,
    failed: null,
    retry: vi.fn(),
    set: vi.fn(async () => undefined),
    undo: vi.fn(async () => undefined),
    ...over,
  }
}

describe('SiteLedgerValueTile', () => {
  it('draws Worth times the multiplier, with the reason and who set it', () => {
    render(<SiteLedgerValueTile worth={{ known: 98551.01, pricedLines: 117 }} state={state()} canSet byName="Dana" />)
    const tile = screen.getByTestId('site-ledger-value')
    expect(screen.getByTestId('site-ledger-value-amount').textContent).toBe('$295,653.03')
    expect(tile.textContent).toContain(WHY)
    expect(tile.textContent).toContain('Set by Dana, Nov 30, 2026.')
    expect(tile.textContent).toContain('The office reads this figure and no one else.')
  })

  it('keeps a new multiplier only with a reason, and hands both to the save', async () => {
    const s = state()
    render(<SiteLedgerValueTile worth={{ known: 100, pricedLines: 2 }} state={s} canSet byName="Dana" />)
    fireEvent.click(screen.getByRole('button', { name: /the multiplier for this site/ }))
    fireEvent.change(screen.getByLabelText('the multiplier for this site'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(screen.getByRole('alert').textContent).toBe('Say why first.')
    expect(s.set).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Why this number'), { target: { value: ' Product, freight, storage and margin ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(s.set).toHaveBeenCalledWith({ multiplier: 5, why: 'Product, freight, storage and margin' }, 'Dana'))
  })

  it('holds the field on a number out of range', () => {
    const s = state()
    render(<SiteLedgerValueTile worth={{ known: 100, pricedLines: 2 }} state={s} canSet byName="Dana" />)
    fireEvent.click(screen.getByRole('button', { name: /the multiplier for this site/ }))
    fireEvent.change(screen.getByLabelText('the multiplier for this site'), { target: { value: '21' } })
    fireEvent.change(screen.getByLabelText('Why this number'), { target: { value: 'Too much' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(screen.getByRole('alert').textContent).toBe('Type 20 or less.')
    expect(s.set).not.toHaveBeenCalled()
  })

  it('is read and not changed by an office reader who is not a dev or a controller', () => {
    render(<SiteLedgerValueTile worth={{ known: 100, pricedLines: 2 }} state={state()} canSet={false} byName="Lee" />)
    expect(screen.getByTestId('site-ledger-value-amount').textContent).toBe('$300.00')
    expect(screen.queryByRole('button', { name: /the multiplier for this site/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('says what fills it when no multiplier is set, and draws no figure', () => {
    render(<SiteLedgerValueTile worth={{ known: 100, pricedLines: 2 }} state={state({ current: null })} canSet byName="Dana" />)
    const tile = screen.getByTestId('site-ledger-value')
    expect(screen.queryByTestId('site-ledger-value-amount')).toBeNull()
    expect(tile.textContent).toContain('Not set')
    expect(tile.textContent).toContain('Worth times a multiplier you set for this site.')
  })

  it('draws no figure on a site with no price, since there is no Worth to multiply', () => {
    render(<SiteLedgerValueTile worth={{ known: 0, pricedLines: 0 }} state={state()} canSet byName="Dana" />)
    expect(screen.queryByTestId('site-ledger-value-amount')).toBeNull()
    expect(screen.getByTestId('site-ledger-value').textContent).toMatch(/no Worth to multiply/)
  })

  it('takes the newest multiplier back on Undo', async () => {
    const s = state()
    render(<SiteLedgerValueTile worth={{ known: 100, pricedLines: 2 }} state={s} canSet byName="Dana" />)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(s.undo).toHaveBeenCalledTimes(1))
  })

  it('while the boxes are read it says so, and never that the site has no price (finding 800)', () => {
    render(<SiteLedgerValueTile worth={{ known: 0, pricedLines: 0 }} state={state()} canSet byName="Dana" reading />)
    const tile = screen.getByTestId('site-ledger-value')
    expect(tile.textContent).toContain('Reading…')
    expect(tile.textContent).toContain('The boxes are still being read.')
    expect(tile.textContent).not.toMatch(/Not set|no Worth to multiply|has a price yet/)
    // The multiplier is known already, so it is still drawn and still a press.
    expect(screen.getByRole('button', { name: /the multiplier for this site/ })).toBeTruthy()
    expect(screen.queryByTestId('site-ledger-value-amount')).toBeNull()
  })

  it('while the multiplier is read it says so, and never Not set (finding 800)', () => {
    render(<SiteLedgerValueTile worth={{ known: 100, pricedLines: 2 }} state={state({ current: null, available: false })} canSet byName="Dana" />)
    const tile = screen.getByTestId('site-ledger-value')
    expect(tile.textContent).toContain('Reading…')
    expect(tile.textContent).toContain('The multiplier is still being read.')
    expect(tile.textContent).not.toMatch(/Not set|not set|a multiplier you set/)
  })

  it('Undo stands on a line of its own, as tall as the multiplier’s press (finding 801)', () => {
    render(<SiteLedgerValueTile worth={{ known: 100, pricedLines: 2 }} state={state()} canSet byName="Dana" />)
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo.style.minHeight).toBe('20px')
    expect(undo.style.lineHeight).toBe('20px')
    // Its line holds nothing else: the sentence that names who set it ends on the line above.
    expect(undo.parentElement?.textContent).toBe('Undo')
  })

  it('says why the multiplier did not load, with a press to read it again and no figure', () => {
    const s = state({ current: null, available: false, failed: new Error('The multiplier was refused.') })
    render(<SiteLedgerValueTile worth={{ known: 100, pricedLines: 2 }} state={s} canSet byName="Dana" />)
    expect(screen.getByTestId('site-ledger-value').textContent).toContain('The multiplier was refused.')
    expect(screen.queryByTestId('site-ledger-value-amount')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Read it again' }))
    expect(s.retry).toHaveBeenCalledTimes(1)
  })
})
