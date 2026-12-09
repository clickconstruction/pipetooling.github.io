// @vitest-environment jsdom
/**
 * The job's change orders on the Job window's Bill tab (punch list #491, PR 4), on the form itself: the money
 * line sits above the lines and reads the form's own total as Now, the card sits under them, and the read is
 * asked for the job and the bid it came from only once the Bill region shows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import type { JobChangeOrderReadRow } from '../../lib/changeOrders/jobChangeOrders'

const db = vi.hoisted(() => ({ job: null as unknown }))
const { loadJobChangeOrders } = vi.hoisted(() => ({ loadJobChangeOrders: vi.fn() }))

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/fetchJobWithDetailsById', () => ({ fetchJobWithDetailsById: async () => db.job }))
vi.mock('../../lib/changeOrders/jobChangeOrdersIo', () => ({ loadJobChangeOrders }))
const { readGcDeskChangeOrders } = vi.hoisted(() => ({ readGcDeskChangeOrders: vi.fn() }))
vi.mock('../../lib/changeOrders/gcDeskChangeOrdersIo', () => ({ readGcDeskChangeOrders }))

import { makeJob, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import JobFormModal from './JobFormModal'

const line = (id: string, name: string, price: number, seq: number) => ({
  id,
  job_id: 'job-ch',
  name,
  count: 1,
  line_unit_price: price,
  line_description: null,
  invoice_id: null,
  sequence_order: seq,
  line_kind: 'work',
  stage_kind: 'any',
  shared_with_gc: false,
})

function row(over: Partial<JobChangeOrderReadRow>): JobChangeOrderReadRow {
  return {
    id: 'co',
    estimate_number: 300,
    title: 'Change order',
    status: 'draft',
    total_cents: 0,
    created_at: '2026-11-10T16:00:00Z',
    sent_at: null,
    acceptor_consented_at: null,
    acceptor_printed_name: null,
    customer_email: null,
    job_ledger_id: null,
    bid_id: 'bid-ch',
    field_write_up: null,
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const ROWS = [
  row({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, acceptor_consented_at: '2026-11-12T15:00:00Z', job_ledger_id: 'job-ch', change_order_fields: { description_of_change: 'Add floor drains, mech room' } }),
  row({ id: 'c', estimate_number: 318, status: 'sent', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z', sent_at: '2026-12-01T17:00:00Z', change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing' } }),
]

/** Cedar Hollow Bldg C: 184,500 of contract lines and 6,240 a change order added. */
function cedarHollow() {
  return makeJob({
    id: 'job-ch',
    hcp_number: '2231',
    job_name: 'Cedar Hollow Bldg C',
    status: 'working',
    bid_id: 'bid-ch',
    revenue: 190_740,
    fixtures: [line('f-rough', 'Rough-in, 24 units', 117_600, 0), line('f-trim', 'Top-out and trim, 24 units', 66_900, 1), line('f-drain', 'Floor drains, mech room', 6_240, 2)],
    invoices: [],
  })
}

async function open(region: 'edit' | 'bill') {
  db.job = cedarHollow()
  renderWithProviders(
    <JobFormModal mode="edit" editJobId="job-ch" initialJob={null} billingCustomerHighlightInitial={false} fixturesSectionHighlightInitial={false} jobPicturesLinkHighlightInitial={false} alsoOpenCreateCustomerModal={false} onClose={() => {}} onSaved={() => {}} embeddedRegion={region} />,
  )
  await settle()
  await screen.findByDisplayValue('Rough-in, 24 units')
}

/** The owner's change order on the GC project that bills Cedar Hollow, as the GC desk holds it. */
const GC_DESK = {
  projects: [{ id: 'p-ch', billing_job_id: 'job-ch' }],
  rows: [{ id: 'g1', project_id: 'p-ch', number: 2, description: 'Owner adds a dog wash station', status: 'signed', sent_on: '2026-11-20', answered_on: '2026-11-24', days: 6, price: 18400 }],
  error: null,
}

describe('the job’s change orders on the Bill tab (punch list #491, PR 4)', () => {
  beforeEach(() => {
    readGcDeskChangeOrders.mockResolvedValue({ projects: [], rows: [], error: null })
  })
  afterEach(() => {
    cleanup()
    loadJobChangeOrders.mockReset()
    readGcDeskChangeOrders.mockReset()
  })

  it('draws the money line above the lines with the form’s total as Now, and the card under them', async () => {
    loadJobChangeOrders.mockResolvedValue(ROWS)
    await open('bill')
    const money = await screen.findByTestId('job-co-money')
    expect(loadJobChangeOrders).toHaveBeenCalledWith({ id: 'job-ch', bidId: 'bid-ch' })
    const text = money.textContent ?? ''
    expect(text).toContain('Contract$184,500.00')
    expect(text).toContain('Change orders on the job (1)+$6,240.00')
    expect(text).toContain('Now$190,740.00')
    expect(text).toContain('Waiting on the customer (1)+$11,875.00')
    const card = screen.getByTestId('job-co-card')
    expect(card.textContent).toContain('Change orders on this job')
    expect(card.textContent).toContain('Reroute 4-inch main at the footing')
    // Above the lines, then under them.
    const lines = screen.getByDisplayValue('Rough-in, 24 units')
    expect(money.compareDocumentPosition(lines) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(lines.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not read the change orders while the window is on another tab', async () => {
    loadJobChangeOrders.mockResolvedValue(ROWS)
    await open('edit')
    await waitFor(() => expect(screen.queryByTestId('job-co-reading')).toBeNull())
    expect(loadJobChangeOrders).not.toHaveBeenCalled()
    expect(readGcDeskChangeOrders).not.toHaveBeenCalled()
    expect(screen.queryByTestId('job-co-money')).toBeNull()
  })

  it('draws the GC desk’s change orders under the job’s own card, read only, and out of the job’s price (PR 6b)', async () => {
    loadJobChangeOrders.mockResolvedValue(ROWS)
    readGcDeskChangeOrders.mockResolvedValue(GC_DESK)
    await open('bill')
    const group = await screen.findByTestId('co-gc-desk')
    expect(readGcDeskChangeOrders).toHaveBeenCalledWith(['job-ch'], true)
    expect(group.textContent).toContain('From the GC desk')
    expect(group.textContent).toContain('Owner adds a dog wash station')
    const card = screen.getByTestId('job-co-card')
    expect(card.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Another contract with another party: the job's price does not move.
    expect(screen.getByTestId('job-co-money').textContent).toContain('Now$190,740.00')
  })

  it('draws no GC desk group on a job no GC project bills', async () => {
    loadJobChangeOrders.mockResolvedValue(ROWS)
    await open('bill')
    await screen.findByTestId('job-co-card')
    expect(readGcDeskChangeOrders).toHaveBeenCalledWith(['job-ch'], true)
    expect(screen.queryByTestId('co-gc-desk')).toBeNull()
  })
})
