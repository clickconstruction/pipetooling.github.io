// @vitest-environment jsdom
/**
 * Render smoke for a person's breakdown on the Bid Board's Health section (punch list #509, PR 2): the
 * card's name line opens the window, the address holds who is open, the window draws the numbers with their
 * rules and the four groups, and a bid's row opens the bid. The counting is the kernels' own tests.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { BidBoardEstimatingPulseSection } from './BidBoardEstimatingPulseSection'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { renderWithProviders } from '../../test/renderSmokeMocks'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => [{ current: null }, null] }))

afterEach(() => cleanup())

// Every name and figure here is made up.
function bid(id: string, name: string, value: number, outcome: string | null, over: { est?: [string, string]; am?: [string, string]; sent?: string } = {}): BidWithBuilder {
  const est = over.est === undefined ? (['u-avery', 'Avery'] as const) : over.est
  return {
    id,
    project_name: name,
    bid_date_sent: over.sent ?? '2026-08-17',
    bid_value: value,
    outcome,
    estimator_id: est[0],
    estimator: { name: est[1], email: `${est[0]}@example.com` },
    account_manager_id: over.am?.[0] ?? null,
    account_manager: over.am ? { name: over.am[1], email: `${over.am[0]}@example.com` } : null,
    customers: { id: 'c-1', name: 'Northgate Builders' },
    bids_gc_builders: null,
  } as unknown as BidWithBuilder
}

const BIDS = [
  bid('w', 'Maple Court Apartments', 60_000, 'won'),
  bid('l', 'Elm Street Clinic', 40_000, 'lost'),
  bid('o', 'Lakeside Senior Living', 20_000, null, { sent: '2020-01-06', am: ['u-avery', 'Avery'] }),
  bid('b', 'Juniper Plaza Retail', 90_000, 'won', { est: ['u-blake', 'Blake'] }),
  bid('b2', 'Orchard Park School Addition', 90_000, 'won', { est: ['u-blake', 'Blake'] }),
  bid('b3', 'Cedar Row Offices', 60_000, 'lost', { est: ['u-blake', 'Blake'] }),
]

describe('a person’s breakdown', () => {
  it('opens from the card’s name line and draws the numbers, the rules and the groups', async () => {
    const openBid = vi.fn()
    renderWithProviders(<BidBoardEstimatingPulseSection filteredBids={BIDS} openBid={openBid} />, { route: '/bids?tab=bid-board' })
    expect(screen.queryByTestId('person-breakdown')).toBeNull()
    const press = document.querySelector('[data-breakdown-press="u-avery"]') as HTMLElement
    expect(press.textContent).toContain('Breakdown')
    fireEvent.click(press)

    const win = within(await screen.findByTestId('person-breakdown'))
    expect(win.getByRole('heading', { name: 'Avery: the bids behind the card' })).toBeTruthy()
    const line = (key: string) => (document.querySelector(`[data-breakdown-line="${key}"]`) as HTMLElement).textContent
    expect(line('touched')).toContain('3')
    expect(line('worth')).toContain('$120,000.00')
    expect(line('byUsd')).toContain('60%')
    expect(line('byUsd')).toContain('$60,000.00 won of $100,000.00 marked.')
    // By size, against the company: from $50k to $500k Avery won her one marked bid, and Blake's loss holds the company to 80%.
    const sizes = within(win.getByTestId('person-breakdown-sizes'))
    expect(sizes.getByRole('heading', { name: 'By the size of the bid, against the company' })).toBeTruthy()
    expect(sizes.getByText('Avery, won by dollars')).toBeTruthy()
    const large = document.querySelector('[data-breakdown-size="large"]') as HTMLElement
    expect(large.textContent).toContain('100%')
    expect(large.textContent).toContain('+20 pts')
    expect(within(large).getByLabelText('20 points above the company')).toBeTruthy()
    expect(large.textContent).toContain('1 won for $60,000.00, 0 lost, 0 with no mark. A small sample. The company wins 80%.')
    expect(large.querySelector('[data-breakdown-company-mark]')).toBeTruthy()
    // A size with nothing marked has no rate, no gap and no mark for the company.
    const small = document.querySelector('[data-breakdown-size="small"]') as HTMLElement
    expect(small.textContent).toContain('no read')
    expect(small.textContent).toContain('No sent bid of this size. The company has none marked.')
    expect(small.querySelector('[data-breakdown-company-mark]')).toBeNull()

    // By GC, against the company: one GC here. Avery won one of her two marked, and the company three of five.
    const gcs = within(win.getByTestId('person-breakdown-gcs'))
    expect(gcs.getByRole('heading', { name: 'By GC, against the company' })).toBeTruthy()
    expect(gcs.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['GC', 'Sent', 'W', 'L', '⏳', 'Avery', 'Company'])
    const gcRow = document.querySelector('[data-breakdown-gc="c:c-1"]') as HTMLElement
    expect(within(gcRow).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Northgate Builders›', '3', '1', '1', '1', '50% *', '60%'])
    expect(document.querySelector('[data-breakdown-gc-rest]')).toBeNull()
    // A GC lists her bids with it, over the window. Escape closes the list and leaves the window.
    fireEvent.click(within(gcRow).getByRole('button', { name: 'Northgate Builders' }))
    const list = within(screen.getByRole('dialog', { name: 'Sent bids' }))
    expect(list.getByText('Avery · Northgate Builders')).toBeTruthy()
    expect(list.getByText('Maple Court Apartments')).toBeTruthy()
    expect(list.queryByText('Juniper Plaza Retail')).toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Sent bids' })).toBeNull()
    expect(screen.getByTestId('person-breakdown')).toBeTruthy()
    // A bid opened from the list closes the list and leaves the window too.
    fireEvent.click(within(gcRow).getByRole('button', { name: 'Northgate Builders' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Sent bids' })).getByText('Elm Street Clinic'))
    expect(openBid).toHaveBeenLastCalledWith(BIDS[1])
    expect(screen.queryByRole('dialog', { name: 'Sent bids' })).toBeNull()
    expect(screen.getByTestId('person-breakdown')).toBeTruthy()

    // The weeks are drawn, and the foot copies the window's address.
    expect(within(win.getByTestId('person-breakdown-weeks')).getByRole('heading', { name: 'The weeks' })).toBeTruthy()
    expect(win.getByText('This breakdown has its own address, so it can be kept or sent.')).toBeTruthy()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    fireEvent.click(win.getByRole('button', { name: 'Copy the link' }))
    expect(writeText).toHaveBeenCalledWith(window.location.href)
    expect(await screen.findByText('Link copied. It opens this breakdown on the Bid Board.')).toBeTruthy()
    // A browser that refuses the clipboard shows the link, to copy by hand.
    writeText.mockRejectedValueOnce(new Error('refused'))
    fireEvent.click(win.getByRole('button', { name: 'Copy the link' }))
    expect(await screen.findByText(`Copy this link: ${window.location.href}`)).toBeTruthy()

    // Avery holds both roles, so the picks are drawn.
    expect(win.getByRole('button', { name: 'Both roles, each bid once' }).getAttribute('aria-pressed')).toBe('true')
    expect(win.getByRole('button', { name: 'Account manager · 1' })).toBeTruthy()

    // The window opens on the list to chase, and a bid's row opens the bid.
    const old = document.querySelector('[data-breakdown-group="waitingOld"]') as HTMLElement
    expect(within(old).getByText('Lakeside Senior Living')).toBeTruthy()
    expect(old.textContent).toContain('95% lost')
    expect(old.textContent).toContain('Northgate Builders · sent Jan 6 · both roles')
    fireEvent.click(document.querySelector('[data-breakdown-bid="o"]') as HTMLElement)
    expect(openBid).toHaveBeenCalledWith(BIDS[2])
    expect(screen.getByTestId('person-breakdown')).toBeTruthy()

    // Another group opens in its place.
    const won = document.querySelector('[data-breakdown-group="won"]') as HTMLElement
    expect(within(won).queryByText('Maple Court Apartments')).toBeNull()
    fireEvent.click(within(won).getByRole('button'))
    expect(within(won).getByText('Maple Court Apartments')).toBeTruthy()
    expect(within(old).queryByText('Lakeside Senior Living')).toBeNull()

    // One role alone.
    fireEvent.click(win.getByRole('button', { name: 'Account manager · 1' }))
    expect(line('touched')).toContain('1')
    expect(line('touched')).toContain('A sent bid that names Avery as account manager.')
    // The comparison follows the pick: as account manager Avery holds one waiting bid, under $50k.
    expect((document.querySelector('[data-breakdown-size="large"]') as HTMLElement).textContent).toContain('No sent bid of this size.')
    expect((document.querySelector('[data-breakdown-size="mid"]') as HTMLElement).textContent).toContain('0 won, 0 lost, 1 with no mark.')

    fireEvent.click(win.getByRole('button', { name: 'Close' }))
    expect(screen.queryByTestId('person-breakdown')).toBeNull()
  })

  it('opens from the address, and a person the bids do not name opens nothing', async () => {
    renderWithProviders(<BidBoardEstimatingPulseSection filteredBids={BIDS} />, { route: '/bids?tab=bid-board&person=u-blake' })
    const win = within(await screen.findByTestId('person-breakdown'))
    expect(win.getByRole('heading', { name: 'Blake: the bids behind the card' })).toBeTruthy()
    // One role: nothing to pick.
    expect(win.queryByRole('button', { name: 'Both roles, each bid once' })).toBeNull()
    cleanup()
    renderWithProviders(<BidBoardEstimatingPulseSection filteredBids={BIDS} />, { route: '/bids?tab=bid-board&person=u-nobody' })
    // Let the names read settle before looking.
    await act(async () => {})
    expect(screen.queryByTestId('person-breakdown')).toBeNull()
  })
})
