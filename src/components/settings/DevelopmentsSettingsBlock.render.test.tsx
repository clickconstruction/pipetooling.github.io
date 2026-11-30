// @vitest-environment jsdom
/**
 * Settings → Manage developments over a fake supabase: the Default GC/Builder pick saves as it changes, and says so
 * once it is kept (finding 592). Made-up names only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import DevelopmentsSettingsBlock from './DevelopmentsSettingsBlock'

const TABLE_ROWS: Record<string, unknown[]> = {
  developments: [{ id: 'd1', name: 'ZZ Test development', master_user_id: 'm1', gc_customer_id: null, archived_at: null }],
  customers: [
    { id: 'c1', name: 'ZZ Test Builder', master_user_id: 'm1', archived_at: null },
    { id: 'c2', name: 'ZZ Test Other Leader', master_user_id: 'm2', archived_at: null },
  ],
  jobs_ledger: [],
}
const updates: Array<{ table: string; patch: unknown }> = []
let updateError: { message: string } | null = null

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string, rows: unknown[]): Record<string, unknown> {
    let wrote = false
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'upsert', 'delete', 'eq', 'in', 'is', 'not', 'order', 'range', 'limit']) builder[m] = () => builder
    builder.update = (patch: unknown) => {
      wrote = true
      updates.push({ table, patch })
      return builder
    }
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: wrote ? updateError : null }).then(onFulfilled, onRejected)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table, TABLE_ROWS[table] ?? []) } }
})

afterEach(() => {
  cleanup()
  updates.length = 0
  updateError = null
})

describe('DevelopmentsSettingsBlock · the Default GC/Builder pick (finding 592)', () => {
  it('saves the pick as it changes and says it was saved, naming the development and the GC', async () => {
    renderWithProviders(<DevelopmentsSettingsBlock />)
    const pick = (await screen.findByLabelText('Default GC for ZZ Test development')) as HTMLSelectElement
    // Only the same leader's customers are offered.
    expect([...pick.options].map((o) => o.textContent)).toEqual(['No default GC', 'ZZ Test Builder'])
    fireEvent.change(pick, { target: { value: 'c1' } })
    expect(await screen.findByText('Saved. ZZ Test development’s default GC is ZZ Test Builder.')).toBeTruthy()
    expect(updates).toEqual([{ table: 'developments', patch: { gc_customer_id: 'c1' } }])
    fireEvent.change(pick, { target: { value: '' } })
    expect(await screen.findByText('Saved. ZZ Test development has no default GC now.')).toBeTruthy()
    expect(updates[1]).toEqual({ table: 'developments', patch: { gc_customer_id: null } })
  })

  it('a pick that was not kept says why, and never says Saved', async () => {
    updateError = { message: 'The development is locked.' }
    renderWithProviders(<DevelopmentsSettingsBlock />)
    const pick = (await screen.findByLabelText('Default GC for ZZ Test development')) as HTMLSelectElement
    fireEvent.change(pick, { target: { value: 'c1' } })
    await waitFor(() => expect(updates.length).toBe(1))
    expect(await screen.findByText(/The development is locked\./)).toBeTruthy()
    expect(screen.queryByText(/^Saved\./)).toBeNull()
  })
})
