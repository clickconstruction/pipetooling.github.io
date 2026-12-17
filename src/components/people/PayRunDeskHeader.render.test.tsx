// @vitest-environment jsdom
/**
 * Render smoke for Pay run's header at a desk (direction B, 2026-12-17): the presses say what they do and open
 * their doors, a figure is the filter, and the weeks with no report are a press of their own.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { PayRunDeskTools, PayRunFigures, type PayRunDeskToolsProps, type PayRunFiguresProps } from './PayRunDeskHeader'

afterEach(cleanup)

function tools(over: Partial<PayRunDeskToolsProps> = {}) {
  const props: PayRunDeskToolsProps = { onMatchCashApp: vi.fn(), onPlanPayouts: vi.fn(), planPayoutsDisabled: false, onDraftPayroll: vi.fn(), draftPayrollDisabled: false, ...over }
  render(
    <MemoryRouter>
      <PayRunDeskTools {...props} />
    </MemoryRouter>,
  )
  return props
}

function figures(over: Partial<PayRunFiguresProps> = {}) {
  const props: PayRunFiguresProps = {
    segment: 'open',
    onSegment: vi.fn(),
    counts: { open: 41, paid: 212, all: 253 },
    openDollars: 48210.4,
    noReport: { weeks: 6, dollars: 3905.75 },
    onNoReport: vi.fn(),
    search: '',
    onSearch: vi.fn(),
    ...over,
  }
  render(<PayRunFigures {...props} />)
  return props
}

describe('PayRunDeskTools', () => {
  it('opens each door from its own press', () => {
    const p = tools()
    fireEvent.click(screen.getByRole('button', { name: 'Match Cash App' }))
    fireEvent.click(screen.getByRole('button', { name: 'Plan payouts' }))
    fireEvent.click(screen.getByRole('button', { name: /^Draft payroll \w{3} \d/ }))
    expect(p.onMatchCashApp).toHaveBeenCalledOnce()
    expect(p.onPlanPayouts).toHaveBeenCalledOnce()
    expect(p.onDraftPayroll).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: 'Pay setup' }).getAttribute('href')).toBe('/people?tab=users&lens=pay')
  })

  it('says why a press is dead', () => {
    tools({ planPayoutsDisabled: true })
    const press = screen.getByRole<HTMLButtonElement>('button', { name: 'Plan payouts' })
    expect(press.disabled).toBe(true)
    expect(press.title).toContain('Every pay report is fully paid')
  })
})

describe('PayRunFigures', () => {
  it('filters by the figure pressed, with the dollars on Open alone', () => {
    const p = figures()
    const open = screen.getByRole('button', { name: /^Open/ })
    expect(open.getAttribute('aria-pressed')).toBe('true')
    expect(open.textContent).toContain('41')
    expect(open.textContent).toContain('$48,210.40')
    const paid = screen.getByRole('button', { name: /^Paid/ })
    expect(paid.textContent).not.toContain('$')
    fireEvent.click(paid)
    expect(p.onSegment).toHaveBeenCalledWith('paid')
  })

  it('draws no dollars on Open when nothing is owed', () => {
    figures({ counts: { open: 0, paid: 253, all: 253 }, openDollars: 0 })
    expect(screen.getByRole('button', { name: /^Open/ }).textContent).not.toContain('$')
  })

  it('opens the weeks with no report, and draws nothing where there are none', () => {
    const p = figures()
    fireEvent.click(screen.getByRole('button', { name: /^No report yet 6 about \$3,905\.75/ }))
    expect(p.onNoReport).toHaveBeenCalledOnce()
    cleanup()
    figures({ noReport: { weeks: 0, dollars: 0 } })
    expect(screen.queryByRole('button', { name: /No report yet/ })).toBeNull()
  })

  it('hands on what is typed in the search', () => {
    const p = figures()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search pay reports by person' }), { target: { value: 'sam' } })
    expect(p.onSearch).toHaveBeenCalledWith('sam')
  })
})
