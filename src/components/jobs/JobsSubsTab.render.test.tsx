// @vitest-environment jsdom
/**
 * Render smoke for Jobs → Subs (v2.2927): the Work / Pay control shows both
 * views, hides for Pay-only roles, and the param helper lands where expected.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { JobsSubsTab, subsViewFromParam } from './JobsSubsTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'

describe('JobsSubsTab', () => {
  it('switches between Work and Pay', () => {
    const onViewChange = vi.fn()
    renderWithProviders(<JobsSubsTab view="work" onViewChange={onViewChange} canSeeWork work={<div>WORK VIEW</div>} pay={<div>PAY VIEW</div>} />)
    expect(screen.getByText('WORK VIEW')).toBeTruthy()
    expect(screen.queryByText('PAY VIEW')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Pay' }))
    expect(onViewChange).toHaveBeenCalledWith('pay')
  })

  it('draws the Ledger when the page hands one in, and not otherwise (#347)', () => {
    const onViewChange = vi.fn()
    const view = renderWithProviders(<JobsSubsTab view="ledger" onViewChange={onViewChange} canSeeWork work={<div>WORK VIEW</div>} pay={<div>PAY VIEW</div>} ledger={<div>LEDGER VIEW</div>} payToolbar={<div>PAY TOOLBAR</div>} />)
    expect(screen.getByText('LEDGER VIEW')).toBeTruthy()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Pay', 'Work', 'Ledger'])
    // The Ledger carries its own search: Pay's toolbar stays off its row.
    expect(screen.queryByText('PAY TOOLBAR')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Pay' }))
    expect(onViewChange).toHaveBeenCalledWith('pay')
    view.unmount()
    // No ledger handed in: no tab, and a ledger link opens Pay, the view the tab opens on.
    renderWithProviders(<JobsSubsTab view="ledger" onViewChange={() => {}} canSeeWork work={<div>WORK VIEW</div>} pay={<div>PAY VIEW</div>} />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Pay', 'Work'])
    expect(screen.getByText('PAY VIEW')).toBeTruthy()
  })

  it('a Pay-only role gets no Ledger, by the control or by the address', () => {
    renderWithProviders(<JobsSubsTab view="ledger" onViewChange={() => {}} canSeeWork={false} work={null} pay={<div>PAY VIEW</div>} ledger={<div>LEDGER VIEW</div>} />)
    expect(screen.getByText('PAY VIEW')).toBeTruthy()
    expect(screen.queryByText('LEDGER VIEW')).toBeNull()
    expect(subsViewFromParam('ledger', false)).toBe('pay')
    expect(subsViewFromParam('ledger', true)).toBe('ledger')
  })

  it('shows Pay only, with no control, when Work is hidden', () => {
    renderWithProviders(<JobsSubsTab view="work" onViewChange={() => {}} canSeeWork={false} work={<div>WORK VIEW</div>} pay={<div>PAY VIEW</div>} />)
    expect(screen.getByText('PAY VIEW')).toBeTruthy()
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('reads the view param', () => {
    expect(subsViewFromParam('pay', true)).toBe('pay')
    expect(subsViewFromParam('work', true)).toBe('work')
    // The tab opens on Pay (punch list #518): no view, or a word it does not know, is Pay.
    expect(subsViewFromParam(null, true)).toBe('pay')
    expect(subsViewFromParam('nonsense', true)).toBe('pay')
    expect(subsViewFromParam(null, false)).toBe('pay')
    expect(subsViewFromParam('work', false)).toBe('pay')
  })

  it('a link that names a work order and no view still opens Work', () => {
    expect(subsViewFromParam(null, true, true)).toBe('work')
    // A view written on the address wins over the work order.
    expect(subsViewFromParam('pay', true, true)).toBe('pay')
    expect(subsViewFromParam('ledger', true, true)).toBe('ledger')
    // A Pay-only role reads Pay whatever the link names.
    expect(subsViewFromParam(null, false, true)).toBe('pay')
  })
})
