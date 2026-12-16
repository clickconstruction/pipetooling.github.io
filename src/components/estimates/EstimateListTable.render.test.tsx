// @vitest-environment jsdom
/**
 * Step 2 of the Estimates map (v2.3869): the list table and the phone cards moved out of the page
 * whole. This smoke pins the seam — the two renderings mount on the same rows, the title and
 * status read, the Customer column appears on request, an accepted row's Create job button calls the
 * parent setter, and the Declined chip reads what the parent hands it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { EstimateListCards, EstimateListTable } from './EstimateListTable'
import type { EstimateListRow } from '../../lib/estimates/estimateListRows'
import { renderSettled } from '../../test/renderSmokeMocks'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

afterEach(() => {
  cleanup()
})

function row(over: Partial<EstimateListRow>): EstimateListRow {
  return {
    id: 'est-1',
    estimate_number: 52,
    title: 'Second-floor rough-in',
    status: 'draft',
    doc_kind: 'estimate',
    total_cents: 245_000,
    customer_id: 'cust-1',
    customer_email: null,
    for_address: '1 Main St',
    line_items_snapshot: [{ line_item: 'Rough-in', description: '', quantity: 1, unit_price_cents: 245_000, amount_cents: 245_000 }],
    options_snapshot: null,
    created_at: '2026-09-20T12:00:00Z',
    updated_at: '2026-09-25T12:00:00Z',
    sent_at: null,
    sent_to_dispatch_at: null,
    job_ledger_id: null,
    project_id: null,
    customers: { name: 'Ana Ruiz', address: '12 Oak St', contact_info: null },
    ...over,
  } as unknown as EstimateListRow
}

const rows = [
  // Accepted and not yet on a job: the row that offers Create job.
  row({ status: 'customer_accepted' }),
  row({ id: 'est-2', estimate_number: 53, title: 'Water heater swap', status: 'sent', sent_at: '2026-09-22T12:00:00Z', customers: null, customer_email: 'pat@example.com', valid_until: '2999-01-01' }),
  row({ id: 'est-3', estimate_number: 54, title: 'Slab leak', status: 'declined', customers: null }),
  // Sent, and its good-through day long behind us: the red chip that lands on the Extend door (v2.6037).
  row({ id: 'est-4', estimate_number: 55, title: 'Repipe the duplex', status: 'sent', sent_at: '2026-09-01T12:00:00Z', customers: null, customer_email: 'clerk@example.com', valid_until: '2020-01-01' }),
]

/** The good-through-passed chip: on the passed row only, pointing at that row's Extend door. */
function expectPassedChipOnRow55() {
  const chips = screen.getAllByTestId('estimate-good-through-passed-chip')
  expect(chips).toHaveLength(1)
  expect(chips[0]?.textContent).toBe('good through passed · extend?')
  expect(chips[0]?.getAttribute('href')).toBe('/estimates/55#extend-good-through')
  // The live row keeps today's chip.
  expect(screen.getByText(/^sent \d+d ago/)).toBeTruthy()
}

describe('EstimateListTable', () => {
  it('renders every row with its title and status, the Customer column on request, and hands an accepted row’s Create job to the parent', async () => {
    const setCreateJobFromListRow = vi.fn()
    await renderSettled(
      <EstimateListTable
        rows={rows}
        setAcceptanceModalEstimateId={() => {}}
        setCreateJobFromListRow={setCreateJobFromListRow}
        showCustomerColumn
        declinedLabelById={{ 'est-3': 'Declined by customer · 2d ago' }}
      />,
      { loaded: () => screen.findByText('Second-floor rough-in') },
    )
    expect(screen.getByText('Water heater swap')).toBeTruthy()
    expect(screen.getByText('Slab leak')).toBeTruthy()
    expect(screen.getByText('Ana Ruiz')).toBeTruthy()
    expect(screen.getByText('pat@example.com')).toBeTruthy()
    expect(screen.getByText('Declined by customer · 2d ago')).toBeTruthy()
    expectPassedChipOnRow55()
    fireEvent.click(screen.getByRole('button', { name: 'Create job from estimate' }))
    expect(setCreateJobFromListRow).toHaveBeenCalledTimes(1)
    expect(setCreateJobFromListRow.mock.calls[0]?.[0]?.id).toBe('est-1')
  })
})

// A change order on a bid and a job, one on a bid alone, and a stray one (punch list #491).
const changeOrderRows = [
  row({ id: 'co-1', estimate_number: 61, title: 'Add two hose bibs', doc_kind: 'change_order', status: 'customer_accepted', bid_id: 'bid-1', job_ledger_id: 'job-1', bids: { id: 'bid-1', bid_number: '412', project_name: 'Cedar Hollow Lot 9', service_type_id: null }, jobs_ledger: { hcp_number: '2087', click_number: null, job_name: 'Cedar Hollow Lot 9', service_type_id: null } }),
  row({ id: 'co-2', estimate_number: 62, title: 'Move the cleanout', doc_kind: 'change_order', bid_id: 'bid-1', bids: { id: 'bid-1', bid_number: '412', project_name: 'Cedar Hollow Lot 9', service_type_id: null } }),
  row({ id: 'co-3', estimate_number: 63, title: 'Upsize the gas line', doc_kind: 'change_order' }),
  row({ id: 'est-9', estimate_number: 64, title: 'Tankless install' }),
]

describe('the For column', () => {
  it('the table has no For column while no row is a change order', async () => {
    await renderSettled(
      <EstimateListTable rows={rows} setAcceptanceModalEstimateId={() => {}} setCreateJobFromListRow={() => {}} />,
      { loaded: () => screen.findByText('Second-floor rough-in') },
    )
    expect(screen.queryByRole('columnheader', { name: 'For' })).toBeNull()
    expect(screen.queryByTestId('estimate-list-for')).toBeNull()
    expect(screen.queryByTestId('estimate-list-for-stray')).toBeNull()
  })

  it('the table names a change order’s bid and job as doors, and says when one is on neither', async () => {
    await renderSettled(
      <EstimateListTable rows={changeOrderRows} setAcceptanceModalEstimateId={() => {}} setCreateJobFromListRow={() => {}} />,
      { loaded: () => screen.findByText('Add two hose bibs') },
    )
    expect(screen.getByRole('columnheader', { name: 'For' })).toBeTruthy()
    // Every row keeps the same count of cells, the plain estimate's For cell empty.
    const counts = screen.getAllByRole('row').map((tr) => tr.querySelectorAll('th,td').length)
    expect(new Set(counts).size).toBe(1)
    const doors = screen.getAllByRole('link', { name: 'B412 Cedar Hollow Lot 9' })
    expect(doors).toHaveLength(2)
    expect(doors[0]?.getAttribute('href')).toBe('/bids?tab=change-order&bidId=bid-1')
    expect(screen.getByRole('link', { name: 'J2087' }).getAttribute('href')).toBe('/jobs?edit=job-1')
    expect(screen.getAllByTestId('estimate-list-for')).toHaveLength(2)
    expect(screen.getByTestId('estimate-list-for-stray').textContent).toBe('not on a bid yet')
    // Finding 1062: the column holds a floor, or a door's words break it down to a few letters a line.
    expect(screen.getByRole('columnheader', { name: 'For' }).style.minWidth).toBe('14rem')
    expect((screen.getByTestId('estimate-list-for-stray').closest('td') as HTMLElement).style.minWidth).toBe('14rem')
    // A desk's door keeps its own line height.
    expect(screen.getByRole('link', { name: 'J2087' }).style.minHeight).toBe('')
  })

  it('a phone card carries the same doors under the customer', async () => {
    await renderSettled(
      <EstimateListCards rows={changeOrderRows} setAcceptanceModalEstimateId={() => {}} setCreateJobFromListRow={() => {}} />,
      { loaded: () => screen.findByText('Add two hose bibs') },
    )
    expect(screen.getAllByRole('link', { name: 'B412 Cedar Hollow Lot 9' })).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'J2087' }).getAttribute('href')).toBe('/jobs?edit=job-1')
    expect(screen.getByTestId('estimate-list-for-stray').textContent).toBe('not on a bid yet')
    // Three change orders carry a For line. The plain estimate has none.
    expect(screen.getAllByText('For')).toHaveLength(3)
    // Finding 1063: on a card every door is a thumb tall.
    for (const door of [...screen.getAllByRole('link', { name: 'B412 Cedar Hollow Lot 9' }), screen.getByRole('link', { name: 'J2087' })]) {
      expect(door.style.minHeight).toBe('44px')
    }
  })
})

describe('EstimateListCards', () => {
  it('renders the same rows as cards with their titles and the customer line', async () => {
    await renderSettled(
      <EstimateListCards rows={rows} setAcceptanceModalEstimateId={() => {}} setCreateJobFromListRow={() => {}} declinedLabelById={{ 'est-3': 'Declined by customer · 2d ago' }} />,
      { loaded: () => screen.findByText('Second-floor rough-in') },
    )
    expect(screen.getByText('Water heater swap')).toBeTruthy()
    expect(screen.getByText('Slab leak')).toBeTruthy()
    expect(screen.getByText('Declined by customer · 2d ago')).toBeTruthy()
    expect(screen.getAllByText(/Ana Ruiz/).length).toBeGreaterThan(0)
    expectPassedChipOnRow55()
  })
})
