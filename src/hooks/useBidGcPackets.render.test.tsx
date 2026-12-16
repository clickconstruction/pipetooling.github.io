// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../test/renderSmokeMocks'
import { BidBoardGcLines, BidPacketHistoryNotice } from '../components/bids/BidBoardGcRows'
import { bidSentCounts } from '../lib/bids/bidSentCounts'
import { perGcSentSummary } from '../lib/bids/gcPackets'
import { useBidGcPackets } from './useBidGcPackets'

const mock = vi.hoisted(() => ({ actor: 'user', from: vi.fn() }))
vi.mock('../lib/supabase', () => ({ supabase: { from: mock.from } }))
vi.mock('./useAuth', () => ({ useAuth: () => ({ user: { id: mock.actor }, role: 'estimator' }) }))

const ok = (data: unknown[]) => ({ data, count: data.length, error: null })
const failed = { data: null, count: null, error: { message: 'Offline' } }
const sent = (day: string) => ({ id: 's', bid_version_id: 'b', sent_on: day, value: 123 })
const versions = [
  { id: 'a', bid_id: 'bid', name: 'Base', customer_id: null, sort_order: 0 },
  { id: 'b', bid_id: 'bid', name: 'Other', customer_id: 'birch', sort_order: 1 },
]
const reads = vi.fn()
let versionRead: unknown
beforeEach(() => {
  mock.actor = 'user'
  versionRead = ok(versions)
  reads.mockReset().mockResolvedValue(ok([sent('2026-11-08')]))
  mock.from.mockImplementation((table: string) => ({
    range() { return this }, select() { return this }, in() { return this }, not() { return this }, order() { return this },
    then(resolve: (data: unknown) => void, reject: (error: unknown) => void) {
      if (table === 'bid_version_sends') return reads().then(resolve, reject)
      if (table === 'bid_versions') return resolve(versionRead)
      resolve(ok(table === 'customers' ? [{ id: 'birch', name: 'Birch' }] : []))
    },
  }))
})
afterEach(cleanup)

function Board({ first = '2026-11-01' }: { first?: string | null }) {
  const bid = { id: 'bid', bid_date_sent: first, bid_original_sent_on: first, customers: { name: 'Fern' }, outcome: null }
  const { packetsByBid, historyStatus, reload } = useBidGcPackets([bid])
  const packets = packetsByBid.bid ?? []
  const counts = bidSentCounts([bid], { scope: { kind: 'all' }, packetsByBid })
  return <>
    <BidPacketHistoryNotice status={historyStatus} retry={reload} />
    <BidBoardGcLines bidId="bid" packets={packets} onChanged={reload} bidOutcome={null} />
    <span data-testid="confirmed">{counts.packetsSent}/{perGcSentSummary(packets)?.sent ?? '-'}</span>
  </>
}

function refresh() {
  act(() => { window.dispatchEvent(new Event('bid-version-sends-changed')) })
}
function verified(bidId = 'bid', userId = mock.actor) {
  act(() => { window.dispatchEvent(new CustomEvent('bid-packet-dates-verified', { detail: { bidId, userId } })) })
}

describe('board GC history', () => {
  it.each([
    ['error', failed], ['missing', { ...failed, error: null }],
    ['partial', { ...ok([]), count: 1 }], ['orphan', ok([{ ...sent('2026-11-04'), bid_version_id: 'missing' }])],
    ['duplicate', ok([sent('2026-11-08'), sent('2026-11-08')])],
  ])('distinguishes %s from a confirmed empty history and retries', async (_, result) => {
    reads.mockResolvedValueOnce(result).mockResolvedValueOnce(ok([]))
    renderWithProviders(<Board first={null} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Retry GC dates' }))
    expect((await screen.findAllByText('not sent'))).toHaveLength(2)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(reads).toHaveBeenCalledTimes(2)
  })

  it('reads a capped second page before confirming dates', async () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ ...sent('2026-11-08'), id: String(i) }))
    reads.mockResolvedValueOnce({ ...ok(rows), count: 1001 })
      .mockResolvedValueOnce({ ...ok([sent('2026-11-14')]), count: 1001 })
    renderWithProviders(<Board />)
    await screen.findByText('sent 11/14')
    expect(reads).toHaveBeenCalledTimes(2)
  })

  it('does not carry a previous send to a reassigned contractor', async () => {
    renderWithProviders(<Board />)
    await screen.findByText('sent 11/8')
    versionRead = ok(versions.map((v) => v.id === 'b' ? { ...v, customer_id: 'maple' } : v))
    reads.mockResolvedValueOnce(failed)
    refresh()
    await screen.findByRole('alert')
    expect(screen.queryByTitle(/last verified/)).toBeNull()
    expect(screen.queryByText('not sent')).toBeNull()
  })

  it('does not invent a packet or a historical date after an initial failure', async () => {
    reads.mockRejectedValueOnce(new Error('Offline'))
    renderWithProviders(<Board />)
    await screen.findByRole('alert')
    expect(screen.getAllByText('unverified')).toHaveLength(2)
    expect(screen.queryByText(/not sent|bid 11|sent 11/)).toBeNull()
    expect(screen.getByTestId('confirmed').textContent).toBe('0/-')
    verified('other')
    verified('bid', 'other')
    expect(reads).toHaveBeenCalledTimes(1)
    verified()
    await screen.findByText('sent 11/8')
    expect(screen.getByTestId('confirmed').textContent).toBe('1/1')
    verified()
    expect(reads).toHaveBeenCalledTimes(2)
  })

  it('marks held dates unverified until a matching re-open succeeds and clears them on actor change', async () => {
    const view = renderWithProviders(<Board />)
    await screen.findByText('sent 11/8')
    reads.mockResolvedValueOnce(failed).mockResolvedValueOnce(ok([sent('2026-11-14')]))
    refresh()
    await screen.findByRole('alert')
    expect(screen.getByTitle(/last verified 11\/8/)).toBeTruthy()
    expect(screen.queryByText(/not sent|bid 11|sent 11/)).toBeNull()
    expect(screen.getByTestId('confirmed').textContent).toBe('0/-')
    verified()
    await screen.findByText('sent 11/14')
    reads.mockResolvedValueOnce(failed)
    mock.actor = 'different'
    view.rerender(<Board />)
    expect(screen.queryByText('sent 11/14')).toBeNull()
    await screen.findByRole('alert')
    expect(screen.queryByTitle(/last verified/)).toBeNull()
  })

  it('ignores late results after a retry with the same IDs and handles failed membership', async () => {
    let finish!: (result: unknown) => void
    reads.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    renderWithProviders(<Board />)
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('not sent')).toBeNull()
    refresh()
    await screen.findByText('sent 11/8')
    await act(async () => { finish(ok([])) })
    expect(screen.getByText('sent 11/8')).toBeTruthy()
    versionRead = failed
    refresh()
    await screen.findByRole('alert')
    expect(screen.getAllByText('unverified')).toHaveLength(2)
    expect(screen.queryByText('not sent')).toBeNull()
  })
})
