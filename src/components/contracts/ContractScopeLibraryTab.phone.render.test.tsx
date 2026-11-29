// @vitest-environment jsdom
/**
 * The Contract library's Scope tab on a narrow screen (punch list #376, findings 437 and 457). Side by side at
 * 375 px its second part was 47 px wide, and each item's four small presses stood past the window's edge. The two
 * parts and each item's row take their layout from the stylesheet now, and the presses wear the marks that make
 * them 44 px for a thumb. The stylesheet's own rules are held by `ContractLibraryModal.tabs.render.test.tsx`.
 * Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'

const { rows } = vi.hoisted(() => ({
  rows: {
    sub_scope_items: [
      { id: 's1', service_type_id: null, kind: 'scope', label: 'Test every line before cover', is_default: true, sequence_order: 1, archived_at: null },
      { id: 's2', service_type_id: null, kind: 'scope', label: 'Furnish and install all fixtures', is_default: false, sequence_order: 2, archived_at: null },
      { id: 's3', service_type_id: null, kind: 'acknowledgement', label: 'My certificate stays current.', is_default: true, sequence_order: 1, archived_at: null },
    ],
    service_types: [{ id: 'st1', name: 'Plumbing', sequence_order: 1 }],
    contract_template_documents: [{ id: 'd1', document_name: 'ZZ Test General Conditions', book_version_date: '2026-10-01' }],
    people: [{ id: 'p1' }],
    person_contract_documents: [],
  } as Record<string, unknown[]>,
}))

vi.mock('../../lib/supabase', () => {
  // A read of any table answers that table's made-up rows, whatever is chained onto it.
  const chain = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'is', 'eq', 'in', 'order', 'neq', 'limit', 'update', 'insert']) b[m] = () => b
    b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve({ data: rows[table] ?? [], error: null }).then(ok, bad)
    return b
  }
  return { supabase: { from: (table: string) => chain(table) } }
})

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ContractScopeLibraryTab } from './ContractScopeLibraryTab'

afterEach(cleanup)

async function scope() {
  renderWithProviders(<ContractScopeLibraryTab canEdit onQuickSend={() => {}} />)
  await screen.findByText('Test every line before cover')
  return screen.getByRole('tabpanel')
}

describe('the Contract library’s Scope tab on a narrow screen', () => {
  it('its two parts wear the mark the stylesheet reads, and carry no columns of their own', async () => {
    const panel = await scope()
    expect(panel.classList.contains('contractLibraryTwoParts')).toBe(true)
    expect(panel.style.display).toBe('')
    expect(panel.style.gridTemplateColumns).toBe('')
    expect(panel.children).toHaveLength(2)
  })

  it('an item’s row and its words leave their layout to the stylesheet, so the presses can go under the words', async () => {
    const panel = await scope()
    const words = within(panel).getByText('Test every line before cover')
    expect(words.classList.contains('contractScopeRowWords')).toBe(true)
    expect(words.style.flex).toBe('')
    const row = words.parentElement!
    expect(row.classList.contains('contractScopeRow')).toBe(true)
    expect(row.style.display).toBe('')
    expect(row.style.flexWrap).toBe('')
  })

  it('an item’s small presses wear the mark for a thumb, and so do Add, its box and Send to…', async () => {
    const panel = await scope()
    const row = within(panel).getByText('Test every line before cover').parentElement!
    const small = within(row).getAllByRole('button')
    expect(small.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['default', 'Move up', 'Move down', 'Remove'])
    for (const b of small) expect(b.classList.contains('contractScopePress'), b.textContent ?? '').toBe(true)
    for (const add of within(panel).getAllByRole('button', { name: 'Add' })) expect(add.classList.contains('contractLibraryPress')).toBe(true)
    expect(within(panel).getByPlaceholderText(/Furnish and install all plumbing fixtures/).classList.contains('contractLibraryField')).toBe(true)
    expect(within(panel).getByRole('button', { name: 'Send to…' }).classList.contains('contractLibraryPress')).toBe(true)
  })

  it('the box that edits an item’s words takes the words’ place in the row', async () => {
    const panel = await scope()
    fireEvent.click(within(panel).getByText('Test every line before cover'))
    const box = within(panel).getByDisplayValue('Test every line before cover')
    expect(box.classList.contains('contractScopeRowWords')).toBe(true)
    expect(box.classList.contains('contractLibraryField')).toBe(true)
    expect(box.style.flex).toBe('')
  })
})
