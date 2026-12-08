// @vitest-environment jsdom
/**
 * Render smokes for **Put it on a bid** (punch list #491, PR 3): the press turns into a search box where it
 * stands, a pause in the typing searches, and a press on a bid found hands it to the caller.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BidPick } from '../../lib/changeOrders/changeOrderOnJobIo'
import { PutOnBidSearch } from './PutOnBidSearch'

const BIDS: BidPick[] = [
  { id: 'bid-1', bid_number: '412', project_name: 'Cedar Hollow Bldg C', service_type_id: 'p', address: '410 Cedar Hollow Dr' },
  { id: 'bid-2', bid_number: '418', project_name: 'Cedar Row', service_type_id: 'p', address: null },
]

function renderSearch(over: { search?: (q: string) => Promise<BidPick[]>; busy?: boolean } = {}) {
  const search = vi.fn(over.search ?? (async () => BIDS))
  const onPick = vi.fn()
  renderWithProviders(<PutOnBidSearch search={search} bidWords={(b) => `BP${b.bid_number} ${b.project_name}`} onPick={onPick} busy={over.busy ?? false} />)
  return { search, onPick }
}

describe('PutOnBidSearch', () => {
  afterEach(() => {
    cleanup()
  })

  it('is one press until it is pressed, then a search box where it stood', () => {
    const { search } = renderSearch()
    expect(screen.queryByRole('searchbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a bid' }))
    expect(screen.getByLabelText('Which bid is this change order for?')).toBeTruthy()
    expect(screen.getByText('Type two letters or more.')).toBeTruthy()
    expect(search).not.toHaveBeenCalled()
  })

  it('searches when the typing pauses, and hands the bid pressed to the caller', async () => {
    const { search, onPick } = renderSearch()
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a bid' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ced' } })
    expect(screen.getByRole('status').textContent).toBe('Searching the bids…')
    const first = await screen.findByRole('button', { name: /BP412 Cedar Hollow Bldg C/ })
    expect(search).toHaveBeenCalledTimes(1)
    expect(search).toHaveBeenCalledWith('ced')
    expect(first.textContent).toContain('410 Cedar Hollow Dr')
    fireEvent.click(screen.getByRole('button', { name: /BP418 Cedar Row/ }))
    expect(onPick).toHaveBeenCalledWith(BIDS[1])
  })

  it('says what to try when nothing is found', async () => {
    renderSearch({ search: async () => [] })
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a bid' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(await screen.findByText('Nothing found for “zzz”. Try the bid’s number, or fewer letters of its name.')).toBeTruthy()
  })

  it('names why a search failed', async () => {
    renderSearch({
      search: async () => {
        throw new Error('permission denied for table bids')
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a bid' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ced' } })
    expect((await screen.findByRole('alert')).textContent).toContain('The bids could not be searched: permission denied for table bids')
  })

  it('folds back to the one press on Cancel and on Escape', () => {
    renderSearch()
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a bid' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('searchbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a bid' }))
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' })
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})
