// @vitest-environment jsdom
/**
 * People → Contracts (finding 839): the four filter presses go dead while a search is typed. Each wore the reason
 * as a title, and a phone shows no title, so there the four went dead with no reason in view. This holds the
 * wiring: with a search typed one line reads under the four, the group points at it, and no press has a title;
 * with no search there is no line. Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import PeopleContractsTab from './PeopleContractsTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const TABLE_ROWS: Record<string, unknown[]> = {
  contract_templates: [],
  contract_template_documents: [],
  person_contract_assignments: [],
  person_contract_documents: [],
  person_trade_companies: [],
  gc_companies: [],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit']) {
      builder[m] = () => builder
    }
    builder.maybeSingle = () => Promise.resolve({ data: null, error: null })
    builder.single = builder.maybeSingle
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(TABLE_ROWS[table] ?? []),
      rpc: () => makeBuilder([]),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
      storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: null }) }) },
    },
  }
})

const people = [
  { id: 'p1', master_user_id: 'm1', kind: 'employee', name: 'Pat Lee', email: 'pat@example.com', phone: null, notes: null },
  { id: 'p2', master_user_id: 'm1', kind: 'employee', name: 'Sam Ortiz', email: null, phone: null, notes: null },
]

const WORDS = 'Search looks across everyone. Clear the search to filter.'

beforeEach(() => {
  window.localStorage.clear()
})
afterEach(cleanup)

describe('People → Contracts: one line under the filter presses while a search is typed (finding 839)', () => {
  it('with no search there is no line, the four are live and none has a title', async () => {
    renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts />)
    const group = await screen.findByRole('group', { name: 'Filter people by contract status' })
    const presses = within(group).getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'))
    expect(presses).toHaveLength(4)
    expect(presses.every((b) => !(b as HTMLButtonElement).disabled && !b.hasAttribute('title'))).toBe(true)
    expect(screen.queryByText(WORDS)).toBeNull()
    expect(document.querySelector('[data-contracts-filter-held-line]')).toBeNull()
    expect(group.hasAttribute('aria-describedby')).toBe(false)
  })

  it('with a search typed the line shows once under the four, the group points at it, and no press has a title', async () => {
    renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts />)
    const group = await screen.findByRole('group', { name: 'Filter people by contract status' })
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people and contracts' }), { target: { value: 'pat' } })

    const lines = screen.getAllByText(WORDS)
    expect(lines).toHaveLength(1)
    const line = lines[0]!
    // Directly under the four: the group's next sibling, not a part of the group.
    expect(group.nextElementSibling).toBe(line)
    expect(line.id).not.toBe('')
    expect(group.getAttribute('aria-describedby')).toBe(line.id)
    expect(line.style.color).toBe('var(--text-muted)')

    const presses = within(group).getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'))
    expect(presses).toHaveLength(4)
    // The four stay dead as they were, and the reason is no longer a title a phone never shows.
    expect(presses.every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
    expect(presses.some((b) => b.hasAttribute('title'))).toBe(false)

    // Clear the search: the line goes and the four come back.
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people and contracts' }), { target: { value: '' } })
    expect(screen.queryByText(WORDS)).toBeNull()
    expect(group.hasAttribute('aria-describedby')).toBe(false)
    expect(presses.every((b) => !(b as HTMLButtonElement).disabled)).toBe(true)
  })
})
