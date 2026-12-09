// @vitest-environment jsdom
/**
 * Render smokes for the office's line under a signed change order on Job window → Bill (punch list #494, PR 3):
 * who on the job was told and who has seen it, each name that has not with its call, and nothing for a role the
 * table hands only its own row. Every name and number is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { jobChangeOrders, type JobChangeOrderReadRow } from '../../lib/changeOrders/jobChangeOrders'
import type { JobChangeOrdersRead } from '../../hooks/useJobChangeOrders'
import type { ChangeReceipt } from '../../lib/jobChanges/changeReceipts'
import { JobChangeOrdersCard } from './JobChangeOrders'

const { readJobChangeReceipts, readToldPeople } = vi.hoisted(() => ({ readJobChangeReceipts: vi.fn(), readToldPeople: vi.fn() }))
vi.mock('../../lib/jobChanges/changeReceiptsIo', () => ({ readJobChangeReceipts, readToldPeople }))
vi.mock('../../lib/estimates/sendEstimateIo', () => ({ postSendEstimate: vi.fn() }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const NOW = new Date('2026-12-08T18:00:00Z')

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
    contract_job_id: null,
    bid_id: 'bid-1',
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const ROWS = [
  row({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, sent_at: '2026-11-10T17:00:00Z', acceptor_consented_at: '2026-11-12T15:00:00Z', job_ledger_id: 'job-1', contract_job_id: 'job-1', change_order_fields: { description_of_change: 'Add floor drains, mech room' } }),
  row({ id: 'c', estimate_number: 318, status: 'sent', total_cents: 1187500, sent_at: '2026-12-01T17:00:00Z', customer_email: 'marla@example.com', change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing' } }),
]

function receipt(over: Partial<ChangeReceipt> & { id: string; userId: string }): ChangeReceipt {
  return { jobId: 'job-1', changeKind: 'change_order_signed', changeId: 'a', title: 'ZZ Test Job · the work changed', body: 'Add floor drains, mech room.', toldAt: '2026-11-12T15:00:05Z', push: 'sent', seenAt: null, ...over }
}

const RECEIPTS = [
  receipt({ id: 'r1', userId: 'ann', seenAt: '2026-11-12T15:10:00Z' }),
  receipt({ id: 'r2', userId: 'bo' }),
  receipt({ id: 'r3', userId: 'cy', push: 'held' }),
  receipt({ id: 'r4', userId: 'di', push: 'papers_owed' }),
]

const PEOPLE = new Map([
  ['ann', { name: 'Ann Test', phone: '512-555-0101' }],
  ['bo', { name: 'Bo Test', phone: '512-555-0102' }],
  ['cy', { name: 'Cy Test', phone: null }],
  ['di', { name: 'Di Test', phone: '512-555-0104' }],
])

function readOf(rows: JobChangeOrderReadRow[]): JobChangeOrdersRead {
  return { result: jobChangeOrders({ job: { id: 'job-1', bidId: 'bid-1' }, rows, jobTotalCents: 19074000, now: NOW }), reading: false, failure: null, reload: vi.fn() }
}

function renderCard(role: string | null, rows: JobChangeOrderReadRow[] = ROWS) {
  renderWithProviders(<JobChangeOrdersCard read={readOf(rows)} bidId="bid-1" jobId="job-1" role={role} onLeave={vi.fn()} onBill={vi.fn()} />)
}

describe('the office’s line under a signed change order', () => {
  beforeEach(() => {
    readJobChangeReceipts.mockReset()
    readToldPeople.mockReset()
    readJobChangeReceipts.mockResolvedValue(RECEIPTS)
    readToldPeople.mockResolvedValue(PEOPLE)
  })
  afterEach(cleanup)

  it('says who was told and who has seen it, and names each one who has not with the call', async () => {
    renderCard('assistant')
    const line = await screen.findByTestId('co-told-a')
    expect(readJobChangeReceipts).toHaveBeenCalledWith(expect.anything(), 'job-1')
    expect(line.textContent).toContain('Told 3 on this job')
    expect(line.textContent).toContain('1 has seen it.')
    // Each name not seen is its own line, in the roster's order of names, and the one not told comes last.
    const names = [...line.querySelectorAll('[data-told-person]')].map((el) => el.getAttribute('data-told-person'))
    expect(names).toEqual(['bo', 'cy', 'di'])
    expect(line.querySelector('[data-told-person="bo"]')?.textContent).toContain('Bo Test has not seen it')
    expect(line.querySelector('[data-told-person="cy"]')?.textContent).toContain('Cy Test has not seen it, held for their hours')
    expect(line.querySelector('[data-told-person="di"]')?.textContent).toContain('Di Test not told, owes the job a paper')
    // The call dials the roster's number. A person with no number has no call.
    expect(within(line).getByRole('link', { name: 'Call Bo' }).getAttribute('href')).toBe('tel:+15125550102')
    expect(within(line).getByRole('link', { name: 'Call Di' }).getAttribute('href')).toBe('tel:+15125550104')
    expect(within(line).queryByRole('link', { name: 'Call Cy' })).toBeNull()
    // The signed row is done, and Done is folded while another row waits. It opens for a change someone has not seen.
    expect(screen.getByRole('button', { name: /Done · 1/ }).getAttribute('aria-expanded')).toBe('true')
    // It sits under the signed row, and a row nobody was told of says nothing.
    expect(within(screen.getByTestId('co-row-a')).getByTestId('co-told-a')).toBeTruthy()
    expect(screen.queryByTestId('co-told-c')).toBeNull()
  })

  it('still counts when the roster hands no names back', async () => {
    readToldPeople.mockRejectedValue(new Error('permission denied'))
    renderCard('estimator')
    const line = await screen.findByTestId('co-told-a')
    expect(line.textContent).toContain('Told 3 on this job')
    expect(line.textContent).toContain('Someone has not seen it')
    expect(within(line).queryByRole('link')).toBeNull()
  })

  it('leaves Done folded once everyone has seen it, and says so when the row is opened', async () => {
    readJobChangeReceipts.mockResolvedValue([receipt({ id: 'r1', userId: 'ann', seenAt: '2026-11-12T15:10:00Z' }), receipt({ id: 'r2', userId: 'bo', seenAt: '2026-11-12T15:12:00Z' })])
    renderCard('master_technician')
    await waitFor(() => expect(readToldPeople).toHaveBeenCalled())
    const done = screen.getByRole('button', { name: /Done · 1/ })
    expect(done.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(done)
    const line = await screen.findByTestId('co-told-a')
    expect(line.textContent).toContain('Told 2 on this job')
    expect(line.textContent).toContain('All 2 have seen it.')
    expect(line.querySelector('[data-told-person]')).toBeNull()
  })

  it('draws no line and reads nothing for a role that is handed only its own row', async () => {
    renderCard('helpers', [ROWS[0]!])
    await waitFor(() => expect(screen.getByTestId('co-row-a')).toBeTruthy())
    expect(readJobChangeReceipts).not.toHaveBeenCalled()
    expect(screen.queryByTestId('co-told-a')).toBeNull()
  })

  it('draws no line when the read fails, and the card stays up', async () => {
    readJobChangeReceipts.mockRejectedValue(new Error('Failed to fetch'))
    renderCard('dev', [ROWS[0]!])
    await waitFor(() => expect(readJobChangeReceipts).toHaveBeenCalled())
    expect(screen.getByTestId('co-row-a')).toBeTruthy()
    expect(screen.queryByTestId('co-told-a')).toBeNull()
  })
})
