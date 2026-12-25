// @vitest-environment jsdom
/**
 * Render smoke for the Offsets Settle-up board (v2.1668 redesign): per-person
 * rows price unpaid reports, unreported hours, credits, and charges into one
 * settle-up number (action rows first, settled last); clicking a person opens
 * the equation-first ledger with a Needs-action list and folded History/Jobs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import PeopleOffsetsTab from './PeopleOffsetsTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { ArchivedRoster } from '../../lib/people/rosterPeople'
import { moneyText } from '../../test/moneyText'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const TABLE_ROWS: Record<string, unknown[]> = {
  person_offsets: [
    { id: 'o1', person_name: 'Abraham', person_id: 'p-abe', type: 'damage', amount: 425, description: 'Cracked windshield', occurred_date: '2026-08-12', pay_stub_id: null, created_at: null },
    { id: 'o2', person_name: 'Trace', person_id: 'p-trace', type: 'employee_credit', amount: 150, description: 'Referral bonus', occurred_date: '2026-07-30', pay_stub_id: null, created_at: null },
    { id: 'o3', person_name: 'Malachi', type: 'backcharge', amount: 50, description: null, occurred_date: '2026-06-01', pay_stub_id: 'applied-stub', created_at: null },
  ],
  pay_stub_payments: [
    { id: 'p1', pay_stub_id: 's1', amount: 1000, paid_at: '2026-08-05T12:00:00Z', memo: 'cashapp', created_at: null, created_by: null },
  ],
  people_hours: [],
  people: [],
  people_crew_jobs: [],
  people_pay_config: [],
  jobs_ledger: [],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'in', 'order', 'range', 'limit', 'or', 'lte', 'gte', 'is', 'not']) {
      builder[m] = () => builder
    }
    builder.single = () => Promise.resolve({ data: rows[0] ?? null, error: null })
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(TABLE_ROWS[table] ?? []),
      rpc: () => Promise.resolve({ data: [], error: null }),
    },
  }
})

const PAY_STUBS = [
  // s1: gross 1840, $1,000 recorded → $840 remaining (Unpaid reports column).
  { id: 's1', person_name: 'Abraham', period_start: '2026-07-26', period_end: '2026-08-01', hours_total: 41.5, gross_pay: 1840, created_at: null, paid_at: null, paid_by: null, paid_note: null },
]

// Who is archived, id first (#29 item 3): Trace's id is archived though no archived name is his;
// Abraham shares a name with an archived account, but his own id is live, so he stays.
const ARCHIVED: ArchivedRoster = {
  byPersonId: new Map([
    ['p-abe', false],
    ['p-trace', true],
  ]),
  byUserId: new Map(),
  names: new Set(['Abraham']),
}

async function findExact(want: string) {
  return screen.findAllByText(moneyText(want))
}

afterEach(cleanup)

describe('PeopleOffsetsTab settle-up board', () => {
  it('prices each column, sorts action rows first, and opens the equation-first ledger', async () => {
    renderWithProviders(
      <PeopleOffsetsTab
        people={[]}
        users={[]}
        payStubs={PAY_STUBS}
        payStubDeductionsByStubId={{}}
        payStubAdditionalByStubId={{}}
        loadPayStubs={() => Promise.resolve()}
        archived={ARCHIVED}
      />,
    )

    expect((await screen.findAllByText('Settle up')).length).toBeGreaterThan(0)
    expect((await screen.findAllByText('Abraham')).length).toBeGreaterThan(0)

    // Abraham: $840 unpaid − $425 charge = owes... no: 840 − 425 = pay $415.
    expect((await findExact('$840.00')).length).toBeGreaterThan(0)
    expect((await findExact('−$425.00')).length).toBeGreaterThan(0)
    expect((await findExact('pay $415.00')).length).toBeGreaterThan(0)
    // Malachi: everything applied → settled, sorted last in the active table.
    expect((await findExact('settled')).length).toBeGreaterThan(0)
    const nameCells = screen.getAllByRole('row').map((r) => r.textContent ?? '')
    expect(nameCells[nameCells.length - 1]).toContain('Malachi')
    // Trace's id is archived → folded into the collapsed Archived users section;
    // his row is hidden until the section expands.
    expect(screen.queryByText(moneyText('pay $150.00'))).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Archived users \(1\)/ }))
    expect((await findExact('pay $150.00')).length).toBeGreaterThan(0)

    // v2.1670: the raw offsets table is folded behind a titled toggle,
    // collapsed by default (its Actions header only appears once expanded).
    expect(screen.queryByText('Actions')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /All offset entries \(3\)/ }))
    expect(await screen.findByText('Actions')).toBeTruthy()

    // Click Abraham → the ledger: equation banner, Needs action rows with
    // verbs, folded History and Jobs toggles, Print ledger… (it took the Pay statement's place, punch list #467).
    fireEvent.click(screen.getAllByText('Abraham')[0]!)
    expect(await screen.findByText(moneyText(/pay Abraham \$415\.00/))).toBeTruthy()
    expect(screen.getByText('Needs action')).toBeTruthy()
    expect(screen.getByText('Partly paid')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Record payment' })).toBeTruthy()
    expect(screen.getByText('Charge')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Apply to report' })).toBeTruthy()
    expect(screen.getByText(/History — /)).toBeTruthy()
    expect(screen.getByText(/Jobs worked — /)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Print ledger…' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pay statement' })).toBeNull()

    // Expand History: the week block shows the report, its payment, and status.
    fireEvent.click(screen.getByText(/History — /))
    expect((await screen.findAllByText(/Week /)).length).toBeGreaterThan(0)
    expect(screen.getByText(/Paid Aug 5.*cashapp/)).toBeTruthy()
    expect(screen.getByText(moneyText('$840.00 still owed'))).toBeTruthy()
  })

  // v2.4900: a report's Less line lowers what it owes. $1,840 gross with a $840 Less line and $1,000 paid
  // is paid in full — Balances and Record payment already read it so, and the database caps payments at net.
  it('a report with a Less line owes its net: the same report with $840 taken off is paid in full', async () => {
    renderWithProviders(
      <PeopleOffsetsTab
        people={[]}
        users={[]}
        payStubs={PAY_STUBS}
        payStubDeductionsByStubId={{ s1: [{ amount: 840 }] }}
        payStubAdditionalByStubId={{}}
        loadPayStubs={() => Promise.resolve()}
        archived={ARCHIVED}
      />,
    )
    expect((await screen.findAllByText('Abraham')).length).toBeGreaterThan(0)
    // Before, the Unpaid reports column read $840.00 (gross − paid) and the net read pay $415.00.
    // Now nothing is owed on the report once the $1,000 payment loads, so only the $425 charge is left.
    expect((await findExact('owes $425.00')).length).toBeGreaterThan(0)
    expect(screen.queryAllByText(moneyText('$840.00'))).toHaveLength(0)
    expect(screen.queryAllByText(moneyText('pay $415.00'))).toHaveLength(0)
    fireEvent.click(screen.getAllByText('Abraham')[0]!)
    expect(await screen.findByText('Needs action')).toBeTruthy()
    expect(screen.queryByText('Partly paid')).toBeNull()
  })

  // Empty states (punch list #184, sweep C): a search with no match quotes it on both lists, and its press clears it.
  it('a search with no match says so on Settle up and the offsets table, and Clear the search brings them back', async () => {
    renderWithProviders(
      <PeopleOffsetsTab
        people={[]}
        users={[]}
        payStubs={PAY_STUBS}
        payStubDeductionsByStubId={{}}
        payStubAdditionalByStubId={{}}
        loadPayStubs={() => Promise.resolve()}
        archived={ARCHIVED}
      />,
    )
    expect((await screen.findAllByText('Abraham')).length).toBeGreaterThan(0)
    const search = screen.getByRole('searchbox', { name: 'Search offsets' }) as HTMLInputElement
    fireEvent.change(search, { target: { value: 'zzzz' } })
    const empties = [...document.querySelectorAll('[data-empty-state]')].map((el) => el.textContent)
    expect(empties).toEqual(['Nobody matches ‘zzzz’. Clear the search', 'No offsets match ‘zzzz’. Clear the search'])
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear the search' })[0]!)
    expect(search.value).toBe('')
    expect(screen.getAllByText('Abraham').length).toBeGreaterThan(0)
  })
})

/** A window as wide as a phone, or a desk: the tab asks matchMedia once for 640 px and under. */
const atWidth = (narrow: boolean) =>
  vi.stubGlobal('matchMedia', () => ({ matches: narrow, addEventListener: () => {}, removeEventListener: () => {} }))

describe('All offset entries, a row’s icon presses (finding 845)', () => {
  afterEach(() => vi.unstubAllGlobals())

  const openEntries = async () => {
    renderWithProviders(<PeopleOffsetsTab people={[]} users={[]} payStubs={PAY_STUBS} payStubDeductionsByStubId={{}} payStubAdditionalByStubId={{}} loadPayStubs={() => Promise.resolve()} archived={ARCHIVED} />)
    fireEvent.click(await screen.findByRole('button', { name: /All offset entries \(3\)/ }))
    await screen.findByText('Actions')
    return [...screen.getAllByRole('button', { name: 'Edit' }), ...screen.getAllByRole('button', { name: 'Delete' }), ...screen.getAllByRole('button', { name: /pay report/ })]
  }

  it('stand a fingertip square on a phone', async () => {
    atWidth(true)
    const presses = await openEntries()
    expect(presses.length).toBeGreaterThanOrEqual(9)
    for (const press of presses) {
      expect(press.style.minHeight).toBe('44px')
      expect(press.style.minWidth).toBe('44px')
    }
  })

  it('take no floor at a desk, where each is the size it was', async () => {
    atWidth(false)
    const presses = await openEntries()
    for (const press of presses) {
      expect(press.style.minHeight).toBe('')
      expect(press.style.minWidth).toBe('')
    }
  })

  // Punch list #520: why a credit's Apply is dead lived in hover text alone, which a touch cannot read.
  it('say on a phone why a credit cannot be applied, under that row alone', async () => {
    atWidth(true)
    await openEntries()
    const words = document.querySelectorAll('[data-phone-words]')
    expect(words).toHaveLength(1)
    expect(words[0]!.textContent).toBe('Apply is off for a credit. A credit cannot be put on a pay report yet.')
    expect(words[0]!.closest('tr')!.textContent).toContain('Referral bonus')
  })

  it('keep that reason in the press’s hover at a desk', async () => {
    atWidth(false)
    await openEntries()
    expect(document.querySelector('[data-phone-words]')).toBeNull()
    expect(screen.getByRole('button', { name: /unavailable for employee credit/ }).getAttribute('title')).toContain('not wired yet')
  })
})

describe('Settle up on a phone (punch list #516)', () => {
  afterEach(() => vi.unstubAllGlobals())
  const tab = () => renderWithProviders(<><PeopleOffsetsTab people={[]} users={[]} payStubs={PAY_STUBS} payStubDeductionsByStubId={{}} payStubAdditionalByStubId={{}} loadPayStubs={() => Promise.resolve()} archived={ARCHIVED} /><Where /></>)
  function Where() {
    return <p data-testid="where">{useLocation().search}</p>
  }

  it('each row says what its figures are, and marks the ones with nothing in them', async () => {
    atWidth(true)
    tab()
    const row = (await screen.findAllByText('Abraham'))[0]!.closest('tr')!
    expect(row.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    const cell = (label: string) => row.querySelector<HTMLElement>(`[data-label="${label}"]`)!
    await vi.waitFor(() => expect(cell('Unpaid').textContent).toBe('$840.00'))
    expect(cell('Unpaid').hasAttribute('data-blank')).toBe(false)
    expect(cell('Credits').hasAttribute('data-blank')).toBe(true)
    expect(row.querySelector('[data-cell="end"]')!.textContent).toBe('pay $415.00')
  })

  it('Record payment in a person’s window goes to Payroll', async () => {
    tab()
    fireEvent.click((await screen.findAllByText('Abraham'))[0]!)
    fireEvent.click(await screen.findByRole('button', { name: 'Record payment' }))
    // It said `tab=payroll`, which is no tab, so the window closed and nothing opened.
    expect(new URLSearchParams(screen.getByTestId('where').textContent ?? '').get('tab')).toBe('pay_stubs')
  })
})
