// @vitest-environment jsdom
/**
 * People → Housing on a phone (punch list #519): a unit is a row that names its figures, with its presses on a line
 * of their own, and a unit's assignments are rows under it. Made-up addresses, people and amounts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import PeopleHousingTab from './PeopleHousingTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

const UNITS = [
  { id: 'h1', address: '12 Invented Lane', rent_per_week: 350, utilities_per_week: 40, insurance_per_week: 10, created_at: null, updated_at: null },
  { id: 'h2', address: '48 Made Up Road', rent_per_week: 300, utilities_per_week: 0, insurance_per_week: 0, created_at: null, updated_at: null },
]
const POSSESSIONS = [{ id: 'p1', housing_id: 'h1', user_id: 'u1', start_date: '2026-11-02', end_date: null, created_at: null }]
const USERS = [{ id: 'u1', email: null, name: 'Ann Sample', role: 'helpers', notes: null, phone: null }]

vi.mock('../../lib/supabase', () => {
  const builder = (rows: unknown[]): Record<string, unknown> => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'is', 'or', 'lte', 'order']) b[m] = () => b
    b.then = (ok?: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok, no)
    return b
  }
  // Read on each call: the factory runs before the rows above are set.
  const rowsOf = (table: string): unknown[] => (table === 'housing_units' ? UNITS : table === 'housing_possessions' ? POSSESSIONS : table === 'users' ? USERS : [])
  return { supabase: { from: (table: string) => builder(rowsOf(table)) } }
})

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('Housing on a phone', () => {
  it('a unit is a row that names its figures and keeps its presses in reach', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleHousingTab users={USERS} />)
    const unit = (await screen.findByText('12 Invented Lane')).closest('tr')!
    expect(unit.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(unit.closest('[data-pay-window]')).not.toBeNull()
    expect(unit.querySelector('[data-cell="title"]')!.textContent).toBe('12 Invented Lane')
    expect(unit.querySelector('[data-label="Rent/wk"]')!.textContent).toBe('$350.00')
    expect(unit.querySelector('[data-label="Assigned to"]')!.textContent).toBe('Ann Sample')
    const presses = unit.querySelector('[data-cell="whole"]')!
    expect([...presses.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Assignments', 'Edit', 'Delete'])
    const empty = screen.getByText('48 Made Up Road').closest('tr')!
    expect(empty.querySelector('[data-label="Assigned to"]')!.hasAttribute('data-blank')).toBe(true)
    const total = screen.getByText('Total').closest('tr')!
    expect(total.querySelector('[data-label="Rent/wk"]')!.textContent).toBe('$650.00')
  })

  it('Assignments opens the unit, whose people are rows with a press that says Remove', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleHousingTab users={USERS} />)
    const unit = (await screen.findByText('12 Invented Lane')).closest('tr')!
    fireEvent.click(within(unit).getByRole('button', { name: 'Assignments' }))
    const start = await screen.findByText('2026-11-02')
    const person = start.closest('tr')!
    expect(person.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(person.querySelector('[data-cell="title"]')!.textContent).toBe('Ann Sample')
    expect(start.getAttribute('data-label')).toBe('Start')
    expect(person.querySelector('[data-label="End"]')!.hasAttribute('data-blank')).toBe(true)
    expect(within(person).getByRole('button').textContent).toBe('×Remove')
  })

  it('the windows are no wider than the phone, and a typed box stays inside its window', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleHousingTab users={USERS} />)
    await screen.findByText('12 Invented Lane')
    fireEvent.click(screen.getByRole('button', { name: '+ Add housing' }))
    const win = screen.getByRole('dialog')
    expect(win.hasAttribute('data-pay-window')).toBe(true)
    expect(win.style.minWidth).toBe('0')
    expect(win.style.boxSizing).toBe('border-box')
  })

  it('a desk draws what it drew: no Assignments press, a bare × and the windows at their own widths', async () => {
    renderWithProviders(<PeopleHousingTab users={USERS} />)
    const unit = (await screen.findByText('12 Invented Lane')).closest('tr')!
    expect(within(unit).queryByRole('button', { name: 'Assignments' })).toBeNull()
    fireEvent.click(unit)
    const person = (await screen.findByText('2026-11-02')).closest('tr')!
    expect(within(person).getByRole('button').textContent).toBe('×')
    fireEvent.click(screen.getByRole('button', { name: '+ Add housing' }))
    expect(screen.getByRole('dialog').style.minWidth).toBe('320px')
  })
})
