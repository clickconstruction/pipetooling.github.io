// @vitest-environment jsdom
/**
 * Documents → Find by address… (punch list #456, step 8). One pick gathers what is filed at the address, two
 * spellings as one: its jobs, its bids and its estimates, each asked for by the address and not cut by a list's
 * newest rows. A failed read says why and offers to read again. An address with nothing says so and offers the lists.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { normalizeAddressKey } from '../../lib/developments/notInIt'
import type { AddressScope } from '../../lib/addresses/byAddress'
import type { PlaceAnswer } from '../../lib/addresses/lookAlikes'
import type { AddressGatherRead } from '../../lib/documents/addressGatherIo'
import type { AddressesRead } from '../../hooks/useAddressesOnFile'

// Every address, name and number here is made up.
const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const QUARRY_BARN = '118 Old Quarry Trl Barn, Sampleton, TX'
const CANYON = '412 Sample Canyon Dr, Exampleville, TX'

const readAddresses = vi.fn<() => Promise<AddressesRead>>()
const readAnswers = vi.fn<() => Promise<PlaceAnswer[]>>()
const readAddressGather = vi.fn<(scope: AddressScope, reader: 'office' | 'estimator' | null) => Promise<AddressGatherRead>>()
const openPaintedMap = vi.fn()
const openInExternalBrowser = vi.fn()
const auth = { role: 'assistant' }
vi.mock('../../hooks/useAddressesOnFile', () => ({ readAddresses: () => readAddresses() }))
vi.mock('../../lib/addresses/placeAnswersIo', () => ({ readAnswers: () => readAnswers() }))
vi.mock('../../lib/documents/addressGatherIo', () => ({ readAddressGather: (scope: AddressScope, reader: 'office' | 'estimator' | null) => readAddressGather(scope, reader) }))
vi.mock('../../lib/paintedMap/paintedMapDoor', () => ({ openPaintedMap: (id: string) => openPaintedMap(id) }))
vi.mock('../../lib/openInExternalBrowser', () => ({ openInExternalBrowser: (url: string) => openInExternalBrowser(url) }))
vi.mock('../../hooks/useAuth', () => {
  const use = () => ({ role: auth.role, readOnly: false, user: { id: 'u1' } })
  return { useAuth: use, useOptionalAuth: use }
})
vi.mock('./PaperSitePicker', () => ({
  PaperSitePicker: ({ onPick, none }: { onPick: (site: unknown) => void; none: { label: string } }) => (
    <div role="dialog">
      <button type="button" onClick={() => onPick({ kind: 'address', key: normalizeAddressKey(QUARRY), address: QUARRY })}>
        pick the quarry
      </button>
      <button type="button" onClick={() => onPick(null)}>
        {none.label}
      </button>
    </div>
  ),
}))

import { DocumentsAddressGather, FindByAddressPress } from './DocumentsByAddress'

const ON_FILE: AddressesRead = {
  rows: [
    { kind: 'job', id: 'j1', address: QUARRY, developmentId: null, label: 'J1340' },
    { kind: 'job', id: 'j2', address: QUARRY_BARN, developmentId: null, label: 'J77' },
    { kind: 'bid', id: 'b1', address: QUARRY, developmentId: null, label: '214' },
    { kind: 'job', id: 'j9', address: CANYON, developmentId: null, label: 'J9' },
  ],
  developments: new Map(),
}
const SAME: PlaceAnswer[] = (() => {
  const [keyA, keyB] = [normalizeAddressKey(QUARRY), normalizeAddressKey(QUARRY_BARN)].sort()
  return [{ keyA: keyA ?? '', keyB: keyB ?? '', same: true, byName: 'Sample Person', at: '2026-11-30T00:00:00Z' }]
})()
const READ: AddressGatherRead = {
  jobs: [
    { id: 'j1', hcp_number: '1340', click_number: null, job_name: 'ZZ Test house', job_address: QUARRY, status: 'working', updated_at: '2026-11-02T18:00:00Z' },
    { id: 'j2', hcp_number: null, click_number: '77', job_name: 'ZZ Test barn', job_address: QUARRY_BARN, status: 'paid', updated_at: '2026-10-02T18:00:00Z' },
  ],
  bids: [{ id: 'b1', bid_number: 214, project_name: 'ZZ Test addition', address: QUARRY, outcome: 'won', bid_date_sent: '2026-09-01', updated_at: '2026-09-02T18:00:00Z' }],
  estimates: [{ id: 'e1', estimate_number: 88, title: 'ZZ Test repipe', status: 'sent', for_address: QUARRY, job_ledger_id: null, bid_id: null, total_cents: 125050, updated_at: '2026-08-02T18:00:00Z' }],
  agreements: [],
  invoices: [],
  photos: [],
  maps: [],
}
const PAPER = { id: 'a1', kind: 'customer_agreement', source_id: 'src-a1', state: 'not_sent', paper_name: 'ZZ Test site paper', with_name: 'ZZ Test Supply', job_id: null, job_hcp_number: null, job_click_number: null, job_name: null, job_address: null, more_jobs: 0, person_id: null, person_kind: null, at: '2026-11-21T18:00:00Z', at_day: '2026-11-21', facts: { status: 'pending' } }
const WITH_PAPERS: AddressGatherRead = {
  ...READ,
  agreements: [PAPER],
  invoices: [{ id: 'i1', invoice_number: 'INV-9', invoice_date: '2026-10-15', amount: 412.5, is_paid: false, link: 'https://example.com/bill.pdf', purchase_order_number: null, house: 'ZZ Test Supply' }],
  photos: [
    { job_id: 'j1', bid_id: null, taken_at: '2026-11-05T18:00:00Z' },
    { job_id: 'j1', bid_id: null, taken_at: '2026-10-05T18:00:00Z' },
  ],
  maps: [{ id: 'm1', name: 'ZZ Test yard map', created_at: '2026-09-09T18:00:00Z', job_id: 'j1', development_id: null }],
}

const site = { kind: 'address' as const, key: normalizeAddressKey(QUARRY), address: QUARRY }
const gather = (onClear = vi.fn()) => {
  render(
    <MemoryRouter>
      <DocumentsAddressGather site={site} onClear={onClear} />
    </MemoryRouter>,
  )
  return onClear
}

beforeEach(() => {
  auth.role = 'assistant'
  openPaintedMap.mockReset()
  openInExternalBrowser.mockReset()
  readAddresses.mockReset().mockResolvedValue(ON_FILE)
  readAnswers.mockReset().mockResolvedValue(SAME)
  readAddressGather.mockReset().mockResolvedValue(READ)
})
afterEach(cleanup)

describe('Documents, Find by address…', () => {
  it('the press opens the window, and a pick or Every address is handed to the page', () => {
    const onPick = vi.fn()
    render(<FindByAddressPress onPick={onPick} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Find by address…' }))
    fireEvent.click(screen.getByRole('button', { name: 'pick the quarry' }))
    expect(onPick).toHaveBeenLastCalledWith(site)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Find by address…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Every address' }))
    expect(onPick).toHaveBeenLastCalledWith(null)
  })

  it('gathers the jobs, bids and estimates under the one address, a spelling answered Same place with it', async () => {
    gather()
    expect(screen.getByText('Reading what is filed at this address…')).toBeTruthy()
    await waitFor(() => expect(screen.getAllByTestId('documents-address-line').length).toBe(4))
    // The lists were asked by the place: both spellings' jobs, and the bid.
    const asked = readAddressGather.mock.calls[0]?.[0]
    expect(asked?.jobIds).toEqual(['j1', 'j2'])
    expect(asked?.bidIds).toEqual(['b1'])
    expect(asked?.keys).toEqual([normalizeAddressKey(QUARRY), normalizeAddressKey(QUARRY_BARN)])
    expect(screen.getByTestId('documents-address-heading').textContent).toContain(`Filed at ${QUARRY}. It is written 2 ways on file.`)
    const jobs = screen.getByTestId('documents-address-jobs')
    expect(within(jobs).getByRole('heading').textContent).toBe('Jobs 2 jobs')
    expect(within(jobs).getByRole('link', { name: 'J1340 · ZZ Test house' }).getAttribute('href')).toBe('/jobs?edit=j1')
    expect(within(jobs).getByText('Working')).toBeTruthy()
    // A row written another way says how, and the heading's own spelling does not repeat.
    expect(within(jobs).getByText(QUARRY_BARN)).toBeTruthy()
    expect(within(jobs).queryByText(QUARRY)).toBeNull()
    expect(within(screen.getByTestId('documents-address-bids')).getByRole('link', { name: 'B214 · ZZ Test addition' }).getAttribute('href')).toBe('/bids?bidId=b1')
    const estimates = screen.getByTestId('documents-address-estimates')
    expect(within(estimates).getByRole('link', { name: 'Estimate 88 · ZZ Test repipe' }).getAttribute('href')).toBe('/estimates/88')
    expect(estimates.textContent).toContain('$1,250')
    expect(screen.queryByTestId('documents-address-waiting')).toBeNull()
  })

  it('gathers the papers, supply invoices, photos and painted maps too, and says in amber what waits on the reader', async () => {
    readAddressGather.mockResolvedValue(WITH_PAPERS)
    gather()
    await waitFor(() => expect(screen.getByTestId('documents-address-agreements')).toBeTruthy())
    // The office reads the Agreements list, so the papers were asked for as the office.
    expect(readAddressGather.mock.calls[0]?.[1]).toBe('office')
    expect(screen.getByTestId('documents-address-waiting').textContent).toBe('1 paper here waits on you.')
    const papers = screen.getByTestId('documents-address-agreements')
    expect(within(papers).getByText('ZZ Test site paper')).toBeTruthy()
    expect(within(papers).getByTestId('documents-address-waits').textContent).toBe('Waits on you. It was never sent.')
    const invoices = screen.getByTestId('documents-address-supply-invoices')
    expect(invoices.textContent).toContain('$412')
    expect(within(invoices).getByText('Unpaid')).toBeTruthy()
    fireEvent.click(within(invoices).getByRole('button', { name: 'ZZ Test Supply · Invoice INV-9' }))
    expect(openInExternalBrowser).toHaveBeenCalledWith('https://example.com/bill.pdf')
    const photos = screen.getByTestId('documents-address-photos')
    expect(within(photos).getByRole('heading').textContent).toBe('Photos 2 photos')
    expect(within(photos).getByRole('link', { name: 'J1340 · ZZ Test house' }).getAttribute('href')).toBe('/jobs?edit=j1')
    fireEvent.click(within(screen.getByTestId('documents-address-painted-maps')).getByRole('button', { name: 'ZZ Test yard map' }))
    expect(openPaintedMap).toHaveBeenCalledWith('m1')
  })

  it('a role the Agreements pill is closed to is asked for no papers and drawn none', async () => {
    auth.role = 'primary'
    readAddressGather.mockResolvedValue({ ...WITH_PAPERS, agreements: null })
    gather()
    await waitFor(() => expect(screen.getByTestId('documents-address-photos')).toBeTruthy())
    expect(readAddressGather.mock.calls[0]?.[1]).toBeNull()
    expect(screen.queryByTestId('documents-address-agreements')).toBeNull()
    expect(screen.queryByTestId('documents-address-waiting')).toBeNull()
  })

  it('a role that reads no answers still gathers, by the cleaned key alone', async () => {
    readAnswers.mockRejectedValue(new Error('refused'))
    gather()
    await waitFor(() => expect(readAddressGather).toHaveBeenCalled())
    expect(readAddressGather.mock.calls[0]?.[0].jobIds).toEqual(['j1'])
  })

  it('a refusal says its reason and offers no Retry', async () => {
    readAddressGather.mockRejectedValueOnce(Object.assign(new Error('permission denied for table estimates'), { code: '42501' }))
    gather()
    await waitFor(() => expect(document.body.textContent ?? '').toContain('Couldn’t read what is filed at this address. You don’t have access to this record.'.replace('don’t', "don't")))
    expect(screen.queryByText('Reading what is filed at this address…')).toBeNull()
    expect(screen.queryByTestId('documents-address-line')).toBeNull()
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull()
  })

  it('a lost signal offers Retry, and the read lands the second time', async () => {
    readAddressGather.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    gather()
    fireEvent.click(await screen.findByRole('button', { name: /retry/i }))
    await waitFor(() => expect(screen.getAllByTestId('documents-address-line').length).toBe(4))
  })

  it('an address with nothing filed says so and offers the lists again', async () => {
    readAddressGather.mockResolvedValue({ jobs: [], bids: [], estimates: [], agreements: [], invoices: [], photos: [], maps: [] })
    readAddresses.mockResolvedValue({ rows: [], developments: new Map() })
    const onClear = gather()
    await waitFor(() => expect(screen.getByText('No jobs or papers at this address yet.')).toBeTruthy())
    fireEvent.click(screen.getAllByRole('button', { name: 'Every address' })[0] as HTMLElement)
    expect(onClear).toHaveBeenCalled()
  })
})
