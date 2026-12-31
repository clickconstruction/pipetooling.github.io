// @vitest-environment jsdom
/** Render tests for the Pricing header's split Share button (v2.2198). */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

import { PricingShareMenu } from './PricingShareMenu'

function setup(over: Partial<Parameters<typeof PricingShareMenu>[0]> = {}) {
  const handlers = { onShare: vi.fn(), onPrint: vi.fn(), onCsv: vi.fn(), onReview: vi.fn(), onCopyFixtures: vi.fn() }
  render(
    <PricingShareMenu
      canShare
      shareDisabled={false}
      shareTitle="Share pricing"
      csvDisabled={false}
      csvTitle=""
      fixturesDisabled={false}
      fixturesTitle=""
      {...handlers}
      {...over}
    />,
  )
  return handlers
}

describe('PricingShareMenu', () => {
  it('Share stays one click; the caret opens the menu with Print / CSV / review', () => {
    const h = setup()
    fireEvent.click(screen.getByLabelText('Share with team'))
    expect(h.onShare).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(screen.getByLabelText(/Print & export/))
    expect(screen.getByRole('menu')).toBeTruthy()
    fireEvent.click(screen.getByText('Print'))
    expect(h.onPrint).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull() // picking closes
  })
  it('review row fires and Escape closes', () => {
    const h = setup()
    fireEvent.click(screen.getByLabelText(/Print & export/))
    fireEvent.click(screen.getByText('Print all prices — review'))
    expect(h.onReview).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByLabelText(/Print & export/))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
  })
  it('a disabled CSV row keeps its tooltip and does not fire', () => {
    const h = setup({ csvDisabled: true, csvTitle: 'Select a price book and ensure Counts and Labor exist' })
    fireEvent.click(screen.getByLabelText(/Print & export/))
    const row = screen.getByText('Download CSV').closest('button')!
    expect(row.disabled).toBe(true)
    expect(row.title).toMatch(/Select a price book/)
    fireEvent.click(row)
    expect(h.onCsv).not.toHaveBeenCalled()
  })
  it('Supply house prices fires, and the supplier menu stays separate', () => {
    const h = setup()
    const caret = screen.getByLabelText(/Supplier quote tools/)
    expect(caret.textContent).toMatch(/Prices from suppliers/)
    fireEvent.click(caret)
    fireEvent.click(screen.getByText('Supply house prices'))
    expect(h.onCopyFixtures).toHaveBeenCalledTimes(1)
  })
  it('a disabled fixtures row keeps its tooltip and does not fire', () => {
    const h = setup({ fixturesDisabled: true, fixturesTitle: 'Add Counts first — nothing to copy yet' })
    fireEvent.click(screen.getByLabelText(/Supplier quote tools/))
    const row = screen.getByText('Supply house prices').closest('button')!
    expect(row.disabled).toBe(true)
    expect(row.title).toMatch(/Add Counts first/)
    fireEvent.click(row)
    expect(h.onCopyFixtures).not.toHaveBeenCalled()
  })
  it('without the share role it renders as Print & export without the team button', () => {
    setup({ canShare: false })
    expect(screen.queryByLabelText('Share with team')).toBeNull()
    fireEvent.click(screen.getByLabelText('Print & export'))
    expect(screen.getByRole('menu')).toBeTruthy()
    expect(screen.getByText('Print all prices — review')).toBeTruthy()
  })
  it('Division 22 codes item shows only when a handler is provided, and fires', () => {
    const h = setup()
    fireEvent.click(screen.getByLabelText(/Supplier quote tools/))
    expect(screen.queryByText('Division 22 codes')).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    const onOpenD22Audit = vi.fn()
    setup({ onOpenD22Audit })
    fireEvent.click(screen.getAllByLabelText(/Supplier quote tools/)[1]!)
    fireEvent.click(screen.getByText('Division 22 codes'))
    expect(onOpenD22Audit).toHaveBeenCalledTimes(1)
    expect(h.onCopyFixtures).not.toHaveBeenCalled()
  })
})
