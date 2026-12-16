// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { JobsListCacheProvider } from '../../contexts/JobsListCacheContext'
import Jobs from '../../pages/Jobs'
import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'
import PeopleSubsLedger from '../people/PeopleSubsLedger'

const db = vi.hoisted(() => ({ refuse: true, reads: 0, empty: false, settled: false }))
vi.mock('../../hooks/useAuth', async () => (await import('../../test/renderSmokeMocks')).useAuthModuleMock())
vi.mock('../../lib/supabase', async () => {
  const stub = (await import('../../test/renderSmokeMocks')).makeSupabaseStub()
  const person = { id: 'sub-a', name: 'Example Sub', kind: 'sub', archived_at: null }
  function from(table: string) {
    const query = stub.from()
    const rows: Record<string, unknown[]> = {
      people: [person],
      people_labor_jobs: db.empty ? [] : [{ id: 'sheet-a', assigned_to_name: person.name, labor_rate: 0, job_date: '2026-12-01', created_at: '2026-12-01T12:00:00Z' }],
      people_labor_job_items: [{ job_id: 'sheet-a', count: 1, hrs_per_unit: 0, is_fixed: true, direct_labor_amount: 125 }],
      people_labor_job_assignees: [{ labor_job_id: 'sheet-a', person_id: person.id, people: person }],
      people_labor_job_payments: db.settled ? [{ id: 'payment-a', job_id: 'sheet-a', amount: 125, created_at: '2026-12-02T12:00:00Z' }] : [],
    }
    if (table in rows) query.then = (ok: (value: unknown) => void) => {
      const payment = table === 'people_labor_job_payments'
      if (payment) db.reads++
      return Promise.resolve(payment && db.refuse
        ? { data: null, error: { code: '42501', message: 'Synthetic refusal' } }
        : { data: rows[table], error: null }).then(ok)
    }
    return query
  }
  return { supabase: { ...stub, from } }
})

beforeAll(installDomShims)
afterEach(() => {
  cleanup()
  Object.assign(db, { refuse: true, reads: 0, empty: false, settled: false })
})

function openLedger(page: string) {
  renderWithProviders(page === 'Jobs'
    ? <JobsListCacheProvider><Jobs /></JobsListCacheProvider>
    : <PeopleSubsLedger balanceDueByPersonId={new Map()} sub={null} onSubChange={() => {}} />,
  { route: '/jobs?tab=subs&view=ledger&by=sub' })
}
const view = () => document.querySelector<HTMLElement>('[data-sub-payments-ledger]')!
const owed = () => view()?.querySelector('[data-ledger-tile="owed"] strong')?.textContent

it.each(['People', 'Jobs'])('%s withholds the ledger through repeated refusal and retries the complete read', async (page) => {
  openLedger(page)
  for (const reads of [4, 8]) {
    await waitFor(() => expect(db.reads).toBe(reads))
    const ledger = within(view())
    expect(view().querySelector('[data-ledger-tile], [data-empty-state]')).toBeNull()
    expect(view().textContent).not.toMatch(/nothing has been paid|paid in full|\$0/i)
    expect(ledger.queryByRole('button', { name: 'Pay' })).toBeNull()
    expect(ledger.getByRole('alert').textContent).toContain("You don't have access")
    if (reads === 8) db.refuse = false
    fireEvent.click(ledger.getByRole('button', { name: 'Retry ledger' }))
  }
  await waitFor(() => expect(owed()).toBe('$125.00'))
  expect(db.reads).toBe(9)
  expect(within(view()).queryByRole('alert')).toBeNull()
})

it.each([true, false])('keeps a verified zero with an empty ledger only when there are no sheets (empty=%s)', async (empty) => {
  Object.assign(db, { refuse: false, empty, settled: true })
  openLedger('People')
  await waitFor(() => expect(owed()).toBe('$0.00'))
  expect(view().textContent?.includes('Nothing has been paid on a sub sheet yet.')).toBe(empty)
  expect(!!within(view()).queryByRole('button', { name: 'Pay' })).toBe(empty)
  expect(db.reads).toBe(empty ? 0 : 1)
})

it('withholds a previously settled Jobs ledger on a failed refresh and recovers the new balance', async () => {
  Object.assign(db, { refuse: false, settled: true })
  openLedger('Jobs')
  await waitFor(() => expect(owed()).toBe('$0.00'))
  const tabs = within(document.querySelector<HTMLElement>('[data-jobs-page-tabs]')!)
  fireEvent.click(tabs.getByRole('button', { name: 'Reports' }))
  Object.assign(db, { refuse: true, settled: false })
  fireEvent.click(tabs.getByRole('button', { name: 'Subs' }))
  await waitFor(() => expect(db.reads).toBe(5))
  expect(view().querySelector('[data-ledger-tile], [data-ledger-line], [data-empty-state]')).toBeNull()
  expect(view().textContent).not.toMatch(/Example Sub|paid in full|\$/i)
  db.refuse = false
  fireEvent.click(within(view()).getByRole('button', { name: 'Retry ledger' }))
  await waitFor(() => expect(owed()).toBe('$125.00'))
})
