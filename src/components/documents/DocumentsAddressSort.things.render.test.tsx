// @vitest-environment jsdom
/**
 * A list whose rows keep no address, sorted by address (punch list #456, step 8): photos, painted maps and sent
 * copies hang off a job or a bid. The addresses on file are read when the sort is turned on. Until they land the list
 * stands as it came, and a read that fails says why and leaves it so, since with no address in hand every row would
 * read No address.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { AddressesRead } from '../../hooks/useAddressesOnFile'

const readAddresses = vi.fn<() => Promise<AddressesRead>>()
vi.mock('../../hooks/useAddressesOnFile', () => ({ readAddresses: () => readAddresses() }))
vi.mock('../../lib/addresses/placeAnswersIo', () => ({ readAnswers: async () => [] }))

import { forgetAddressSortPlaces, useAddressSort } from '../../hooks/useAddressSort'
import { addressBands } from '../../lib/addresses/byAddress'
import { photoRowThings } from '../../lib/documents/ledgerRowAddresses'
import { AddressSortControl, AddressSortSentence } from './DocumentsAddressSort'

// Every address here is made up.
const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const CANYON = '412 Sample Canyon Dr, Exampleville, TX'

type Photo = { id: string; job_id: string | null; bid_id: string | null }
const PHOTOS: Photo[] = [
  { id: 'p1', job_id: 'j1', bid_id: null },
  { id: 'p2', job_id: null, bid_id: 'b1' },
  { id: 'p3', job_id: null, bid_id: null },
  { id: 'p4', job_id: 'j1', bid_id: null },
  { id: 'p5', job_id: 'j2', bid_id: null },
]
const ON_FILE: AddressesRead = {
  rows: [
    { kind: 'job', id: 'j1', address: QUARRY, developmentId: null },
    { kind: 'job', id: 'j2', address: null, developmentId: null },
    { kind: 'bid', id: 'b1', address: CANYON, developmentId: null },
  ],
  developments: new Map(),
}
const idOf = (p: Photo) => p.id

function List() {
  const sort = useAddressSort({ rows: PHOTOS, thingsOf: photoRowThings, idOf, noun: 'photo' })
  const bands = sort.groups ? addressBands(sort.groups) : [{ key: 'day', label: 'Today', rows: PHOTOS }]
  return (
    <div>
      <AddressSortControl on={sort.on} onChange={sort.setOn} />
      <AddressSortSentence text={sort.sentence} failure={sort.failure} />
      {bands.map((b) => (
        <div key={b.key} data-testid="band">
          {b.label}: {b.rows.map((r) => r.id).join(' ')}
        </div>
      ))}
    </div>
  )
}

const bands = () => screen.getAllByTestId('band').map((b) => b.textContent)

beforeEach(() => {
  forgetAddressSortPlaces()
  readAddresses.mockReset().mockResolvedValue(ON_FILE)
})
afterEach(cleanup)

describe('a list whose rows hang off a job or a bid, sorted by address', () => {
  it('reads no address until the sort is turned on, then stands under each job’s or bid’s address', async () => {
    render(<List />)
    expect(bands()).toEqual(['Today: p1 p2 p3 p4 p5'])
    expect(readAddresses).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'By address' }))
    await waitFor(() => expect(bands()).toEqual([`${QUARRY}: p1 p4`, `${CANYON}: p2`, 'No address: p3 p5']))
    expect(screen.getByTestId('documents-address-sort-line').textContent).toBe('2 addresses. 2 photos with no address are last.')
    expect(readAddresses).toHaveBeenCalledTimes(1)
  })

  it('stands as it came while the addresses are on their way', async () => {
    let land: (read: AddressesRead) => void = () => undefined
    readAddresses.mockReturnValue(new Promise<AddressesRead>((resolve) => (land = resolve)))
    render(<List />)
    fireEvent.click(screen.getByRole('button', { name: 'By address' }))
    expect(bands()).toEqual(['Today: p1 p2 p3 p4 p5'])
    expect(screen.queryByTestId('documents-address-sort-line')).toBeNull()
    land(ON_FILE)
    await waitFor(() => expect(bands().length).toBe(3))
  })

  it('a read that fails says why and leaves the list as it came, never every row under No address', async () => {
    readAddresses.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<List />)
    fireEvent.click(screen.getByRole('button', { name: 'By address' }))
    const failed = await screen.findByTestId('documents-address-sort-failed')
    expect(failed.getAttribute('role')).toBe('alert')
    expect((failed.textContent ?? '').length).toBeGreaterThan(10)
    expect(bands()).toEqual(['Today: p1 p2 p3 p4 p5'])
    // Newest first clears the words.
    fireEvent.click(screen.getByRole('button', { name: 'Newest first' }))
    expect(screen.queryByTestId('documents-address-sort-failed')).toBeNull()
  })
})
