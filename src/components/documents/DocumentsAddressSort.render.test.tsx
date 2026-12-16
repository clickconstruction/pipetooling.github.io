// @vitest-environment jsdom
/**
 * A Documents list sorted by address (punch list #456, step 8). The press turns the sort on, each address has a band
 * with its count, the rows with no address stand last under a band that says so, and two spellings a person answered
 * Same place stand under one address once the answers are read. A read of the answers that fails costs that join and
 * never the list.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { normalizeAddressKey } from '../../lib/developments/notInIt'
import type { PlaceAnswer } from '../../lib/addresses/lookAlikes'

const readAnswers = vi.fn<() => Promise<PlaceAnswer[]>>()
vi.mock('../../lib/addresses/placeAnswersIo', () => ({ readAnswers: () => readAnswers() }))

import { forgetAddressSortPlaces, useAddressSort } from '../../hooks/useAddressSort'
import { AddressBandRow, AddressSortControl, AddressSortSentence } from './DocumentsAddressSort'

// Every address here is made up.
const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const QUARRY_LONG = '118 Old Quarry Trail, Sampleton, TX 78000'
const QUARRY_BARN = '118 Old Quarry Trl Barn, Sampleton, TX'
const CANYON = '412 Sample Canyon Dr, Exampleville, TX'

type Job = { id: string; name: string; address: string | null }
const JOBS: Job[] = [
  { id: 'j1', name: 'ZZ Test canyon', address: CANYON },
  { id: 'j2', name: 'ZZ Test quarry', address: QUARRY_LONG },
  { id: 'j3', name: 'ZZ Test nowhere', address: null },
  { id: 'j4', name: 'ZZ Test barn', address: QUARRY_BARN },
  { id: 'j5', name: 'ZZ Test quarry two', address: QUARRY },
]
const addressesOf = (j: Job) => [j.address]
const idOf = (j: Job) => j.id

function List({ jobs = JOBS, max = 200 }: { jobs?: Job[]; max?: number }) {
  const sort = useAddressSort({ rows: jobs, addressesOf, idOf, noun: 'job', cap: { read: jobs.length, max } })
  return (
    <div>
      <AddressSortControl on={sort.on} onChange={sort.setOn} />
      <AddressSortSentence text={sort.sentence} />
      <table>
        <tbody>
          {sort.lines.flatMap(({ row, id, band }) => [
            band ? <AddressBandRow key={`band:${id}`} group={band} noun="job" colSpan={1} /> : null,
            <tr key={id} data-testid="job-row">
              <td>{row.name}</td>
            </tr>,
          ])}
        </tbody>
      </table>
    </div>
  )
}

/** The table as read down the page: a band's words, then its rows' names. */
const readDown = () => [...document.querySelectorAll('tbody tr')].map((tr) => (tr.textContent ?? '').replace(/\s+/g, ' ').trim())

beforeEach(() => {
  forgetAddressSortPlaces()
  readAnswers.mockReset()
  readAnswers.mockResolvedValue([])
})
afterEach(cleanup)

describe('a Documents list sorted by address', () => {
  it('opens newest first: the rows as they came, no band, no line, and the answers not read', () => {
    render(<List />)
    expect(readDown()).toEqual(['ZZ Test canyon', 'ZZ Test quarry', 'ZZ Test nowhere', 'ZZ Test barn', 'ZZ Test quarry two'])
    expect(screen.queryByTestId('documents-address-band')).toBeNull()
    expect(screen.queryByTestId('documents-address-sort-line')).toBeNull()
    expect(screen.getByRole('button', { name: 'Newest first' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'By address' }).getAttribute('aria-pressed')).toBe('false')
    expect(readAnswers).not.toHaveBeenCalled()
  })

  it('By address puts the rows under their addresses, two spellings as one, and no address last', () => {
    render(<List />)
    fireEvent.click(screen.getByRole('button', { name: 'By address' }))
    expect(readDown()).toEqual([
      `${QUARRY_BARN} 1 job`,
      'ZZ Test barn',
      `${QUARRY_LONG} 2 jobs`,
      'ZZ Test quarry',
      'ZZ Test quarry two',
      `${CANYON} 1 job`,
      'ZZ Test canyon',
      'No address 1 job names no address.',
      'ZZ Test nowhere',
    ])
    expect(screen.getByTestId('documents-address-sort-line').textContent).toBe('3 addresses. 1 job with no address is last.')
    expect(screen.getAllByTestId('job-row').length).toBe(JOBS.length)
    expect(screen.getByRole('button', { name: 'By address' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('an address answered Same place joins its other spelling once the answers are read', async () => {
    const [keyA, keyB] = [normalizeAddressKey(QUARRY), normalizeAddressKey(QUARRY_BARN)].sort()
    readAnswers.mockResolvedValue([{ keyA: keyA ?? '', keyB: keyB ?? '', same: true, byName: 'Sample Person', at: '2026-11-30T00:00:00Z' }])
    render(<List />)
    fireEvent.click(screen.getByRole('button', { name: 'By address' }))
    await waitFor(() => expect(screen.getAllByTestId('documents-address-band').length).toBe(3))
    expect(within(screen.getAllByTestId('documents-address-band')[0] as HTMLElement).getByText('3 jobs')).toBeTruthy()
    expect(screen.getByTestId('documents-address-sort-line').textContent).toBe('2 addresses. 1 job with no address is last.')
    expect(readAnswers).toHaveBeenCalledTimes(1)
  })

  it('a read of the answers that fails costs the join and never the list', async () => {
    readAnswers.mockRejectedValue(new Error('the read was refused'))
    render(<List />)
    fireEvent.click(screen.getByRole('button', { name: 'By address' }))
    await waitFor(() => expect(readAnswers).toHaveBeenCalled())
    expect(screen.getAllByTestId('job-row').length).toBe(JOBS.length)
    expect(screen.getAllByTestId('documents-address-band').length).toBe(4)
  })

  it('a list cut at its cap says so, and Newest first puts the rows back', () => {
    render(<List max={5} />)
    fireEvent.click(screen.getByRole('button', { name: 'By address' }))
    expect(screen.getByTestId('documents-address-sort-line').textContent).toBe('3 addresses. 1 job with no address is last. These are the newest 5 jobs.')
    fireEvent.click(screen.getByRole('button', { name: 'Newest first' }))
    expect(readDown()).toEqual(['ZZ Test canyon', 'ZZ Test quarry', 'ZZ Test nowhere', 'ZZ Test barn', 'ZZ Test quarry two'])
    expect(screen.queryByTestId('documents-address-sort-line')).toBeNull()
  })

  it('the address and the counts are drawn as values, apart from the words', () => {
    render(<List />)
    fireEvent.click(screen.getByRole('button', { name: 'By address' }))
    const quarry = screen.getAllByTestId('documents-address-band')[1] as HTMLElement
    expect(within(quarry).getByText(QUARRY_LONG).getAttribute('data-value')).toBe('worked-out')
    expect(within(quarry).getByText('2 jobs').getAttribute('data-value')).toBe('worked-out')
  })
})
