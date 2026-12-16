// @vitest-environment jsdom
/**
 * Render smokes for the GC desk's group of the change orders list (punch list #491, PR 6): read-only rows, each a
 * door to the GC desk, with the price drawn only on a line that carries one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { gcDeskChangeOrderLines, type GcDeskChangeOrderRow } from '../../lib/changeOrders/gcDeskChangeOrders'
import { GcDeskChangeOrderRows } from './GcDeskChangeOrderRows'

const NOW = new Date('2026-12-08T18:00:00Z')
const PROJECTS = [{ id: 'p-a', billing_job_id: 'job-a' }]
const ROWS: GcDeskChangeOrderRow[] = [
  { id: 'sent', project_id: 'p-a', number: 2, description: 'Owner adds a dog wash station', status: 'sent', sent_on: '2026-12-05', answered_on: null, days: 6, price: 18400 },
  { id: 'signed', project_id: 'p-a', number: 1, description: 'Bollards at the loading dock', status: 'signed', sent_on: '2026-11-20', answered_on: '2026-11-24', days: 0, price: 5200 },
]

function renderRows(money: boolean, over: { framed?: boolean; lead?: boolean } = {}) {
  const onOpen = vi.fn()
  const lines = gcDeskChangeOrderLines({ projects: PROJECTS, rows: ROWS, money, now: NOW })
  renderWithProviders(<GcDeskChangeOrderRows lines={lines} onOpen={onOpen} framed={over.framed} leadFor={over.lead ? () => 'JP-2229 Bldg A' : undefined} />)
  return { onOpen }
}

afterEach(cleanup)

describe('GcDeskChangeOrderRows', () => {
  it('draws the group with its count, each row with its chip, its state and its days', () => {
    renderRows(true)
    const group = screen.getByTestId('co-gc-desk')
    expect(group.getAttribute('aria-label')).toBe('From the GC desk')
    expect(group.textContent).toContain('From the GC desk · 2')
    const sent = screen.getByTestId('co-gc-row-gc:sent')
    expect(sent.textContent).toContain('CO 2')
    expect(sent.textContent).toContain('Owner adds a dog wash station')
    expect(sent.textContent).toContain('GC desk')
    expect(sent.querySelector('[data-state="sent"]')?.textContent).toBe('Sent')
    expect(sent.textContent).toContain('3 days ago · signs in the portal · +6 days')
    expect(screen.getByTestId('co-gc-row-gc:signed').textContent).toContain('Nov 24')
  })

  it('shows the price to the money team, and opens the project’s Change orders window', () => {
    const { onOpen } = renderRows(true)
    const sent = screen.getByTestId('co-gc-row-gc:sent')
    expect(sent.textContent).toContain('+$18,400.00')
    fireEvent.click(within(sent).getByRole('button', { name: 'Change order 2 on the GC desk' }))
    fireEvent.click(within(sent).getByRole('button', { name: /Owner adds a dog wash station/ }))
    expect(onOpen.mock.calls).toEqual([['/gc?changes=p-a'], ['/gc?changes=p-a']])
  })

  it('shows no amount to the rest of the office, and opens the project', () => {
    const { onOpen } = renderRows(false)
    expect(screen.getByTestId('co-gc-desk').textContent).not.toContain('$')
    fireEvent.click(within(screen.getByTestId('co-gc-row-gc:signed')).getByRole('button', { name: 'Change order 1 on the GC desk' }))
    expect(onOpen.mock.calls).toEqual([['/gc?focus=p-a']])
  })

  it('leads a row with its job where the list holds more than one, and frames itself where it stands alone', () => {
    renderRows(true, { framed: true, lead: true })
    expect(within(screen.getByTestId('co-gc-row-gc:sent')).getByTestId('co-gc-row-lead').textContent).toBe('JP-2229 Bldg A')
    expect(screen.getByTestId('co-gc-desk').style.borderRadius).toBe('8px')
  })

  it('draws nothing with no line', () => {
    renderWithProviders(<GcDeskChangeOrderRows lines={[]} onOpen={() => {}} />)
    expect(screen.queryByTestId('co-gc-desk')).toBeNull()
  })
})
