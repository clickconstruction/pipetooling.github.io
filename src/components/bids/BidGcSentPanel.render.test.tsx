// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ValuesInPlaceOff } from '../valuesInPlace/ValuesInPlace'
import { BidWindowModal } from './BidWindowModal'
import { BidGcSentPanel } from './BidGcSentPanel'

const mock = vi.hoisted(() => ({ from: vi.fn(), toast: vi.fn(), rollup: vi.fn(), close: vi.fn(), lane: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { from: mock.from, auth: { getUser: async () => ({ data: { user: { id: 'tester' } } }) } } }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'tester' }, role: 'estimator' }) }))
vi.mock('../../contexts/ToastContext', async (load) => ({ ...await load<typeof import('../../contexts/ToastContext')>(), useToastContext: () => ({ showToast: mock.toast }) }))
vi.mock('../../contexts/ConfirmDialogContext', async (load) => ({
  ...await load<typeof import('../../contexts/ConfirmDialogContext')>(), useConfirmDialog: () => async () => true,
}))
vi.mock('../../lib/bids/bidSentTelemetry', () => ({ recordBidSentLane: mock.lane }))
vi.mock('../../lib/fetchBidForPreview', () => ({ fetchBidForPreview: async () => ({ bid: null, error: null }) }))
vi.mock('./BidPreviewModal', () => ({ BidPreviewModal: () => null }))
vi.mock('./BidBoardGcRows', () => ({ undoneToast: vi.fn() }))
vi.mock('../../lib/bids/gcPacketOutcome', () => ({}))

const day = (id: string, sent_on: string) => ({ bid_version_id: id, sent_on, value: null })
const first = '2026-11-04'
const latest = '2026-11-08'
const revised = '2026-11-12'
const changed = [day('b', revised), day('c', revised)]
const sibling = day('a', first)
const prior = day('b', '2026-11-06')
const original = [sibling, prior, day('b', latest), day('c', latest), day('d', '2026-11-07')]
const moved = [sibling, prior, ...changed, day('d', '2026-11-07')]
const versions = ['a', 'b', 'c', 'd'].map((id) => ({ id, customer_id: id === 'a' ? null : 'birch', name: id }))
const error = { code: '42501', message: 'Access denied' }
const ok = (data: unknown) => ({ data, error: null })
const refused = { data: null, error }
const update = vi.fn()
const insert = vi.fn()
const filter = vi.fn()
const event = vi.fn()

// Queue a reply for each table call. The same query object records the update filters and returned columns.
function reply(result: unknown) {
  const query = {
    eq: filter, in: filter, select: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    update, insert, delete: vi.fn().mockReturnThis(), then: (resolve: (value: unknown) => void) => resolve(result),
  }
  return query
}

beforeEach(() => {
  vi.clearAllMocks()
  mock.from.mockReset()
  update.mockReturnThis()
  insert.mockReturnThis()
  filter.mockReturnThis()
  window.addEventListener('bid-version-sends-changed', event)
})
afterEach(() => {
  window.removeEventListener('bid-version-sends-changed', event)
  cleanup()
})

function open(sends = original, off = false, readFailed = false) {
  const responses: Record<string, unknown> = {
    bid_versions: versions,
    bid_version_sends: sends,
    bid_gc_recipients: [{ customer_id: 'shared', customers: { name: 'Grove Works' } }],
    bids_submission_entries: [],
    customers: [{ id: 'birch', name: 'Birch Works' }],
  }
  mock.from.mockImplementation((table: string) => reply(readFailed && table === 'bid_version_sends' ? refused : ok(responses[table])))
  renderWithProviders(
    <BidWindowModal bidId="sample" onRequestClose={mock.close} onNavigateToBidsTab={vi.fn()}>
      <ValuesInPlaceOff off={off}>
        <BidGcSentPanel bidId="sample" ownGcName="Fern Works" currentBidDateSent={first} onRollupDateChanged={mock.rollup} />
      </ValuesInPlaceOff>
    </BidWindowModal>,
  )
}

const press = (who = 'Birch') => screen.findByRole('button', { name: new RegExp('Sent date for ' + who) })
const input = () => screen.getByLabelText('Sent date for Birch Works') as HTMLInputElement
async function edit(date = revised) {
  fireEvent.click(await press())
  fireEvent.change(input(), { target: { value: date } })
}
function answers(...results: unknown[]) {
  mock.from.mockReset()
  filter.mockClear()
  for (const result of results) mock.from.mockReturnValueOnce(reply(result))
}

describe('the date in a sent packet', () => {
  it('opens only that packet, returns focus and consumes Escape before the bid window', async () => {
    open()
    await edit()
    expect(document.activeElement).toBe(input())
    expect(screen.queryByRole('button', { name: /Date…/ })).toBeNull()
    const derived = screen.getAllByText(first, { selector: '[data-value="worked-out"]' })
    expect(derived).toHaveLength(2)
    for (const date of derived) expect(date.closest('button')).toBeNull()
    expect(screen.queryByRole('button', { name: /Grove/ })).toBeNull()
    fireEvent.keyDown(input(), { key: 'Escape' })
    expect(mock.close).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(await press())
    fireEvent.click(await press('Fern'))
    fireEvent.click(await press())
    expect(screen.queryByLabelText('Sent date for Fern Works')).toBeNull()
    expect(input().value).toBe(latest)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(await press())
    expect(update).not.toHaveBeenCalled()
    expect(mock.rollup).not.toHaveBeenCalled()
  })

  it('keeps a later date on the targeted versions only and leaves the earliest send alone', async () => {
    open()
    await edit()
    answers(ok(changed), ok(moved), ok([{ id: 'sample', bid_date_sent: first }]))
    fireEvent.keyDown(input(), { key: 'Enter' })
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(first))
    expect(mock.from.mock.calls).toEqual([['bid_version_sends'], ['bid_version_sends'], ['bids']])
    expect(filter.mock.calls.slice(0, 3)).toEqual([['bid_id', 'sample'], ['bid_version_id', ['b', 'c']], ['sent_on', latest]])
    expect(update.mock.calls).toEqual([[{ sent_on: revised }], [{ bid_date_sent: first }]])
    expect((await press()).textContent).toBe(revised)
    expect(document.activeElement).toBe(await press())
    expect((await press('Fern')).textContent).toBe(first)
    expect(event).toHaveBeenCalledTimes(1)
    expect(mock.toast).toHaveBeenCalledWith(expect.stringContaining('Birch Works'), 'success')
  })

  it('uses the new earliest day if the first packet moves behind a sibling’s older send', async () => {
    open()
    fireEvent.click(await press('Fern'))
    fireEvent.change(screen.getByLabelText('Sent date for Fern Works'), { target: { value: revised } })
    const row = day('a', revised)
    answers(ok([row]), ok([row, ...original.slice(1)]), ok([{ id: 'sample', bid_date_sent: prior.sent_on }]))
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(prior.sent_on))
    expect((await press()).textContent).toBe(latest)
  })

  it.each([
    ['write error', [refused]], ['zero rows', [ok([])]], ['partial update', [ok(changed.slice(0, 1))]],
    ['read failed', [ok(changed), refused]], ['empty refresh', [ok(changed), ok([])]],
    ['unchanged refresh', [ok(changed), ok(original)]], ['rollup refused', [ok(changed), ok(moved), ok([])]],
    ['rollup failed', [ok(changed), ok(moved), refused]],
  ] as const)('keeps the draft without false success on %s', async (_, results) => {
    open()
    await edit()
    answers(...results)
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await screen.findByRole('alert')
    expect(input().value).toBe(revised)
    expect(mock.from).toHaveBeenCalledTimes(results.length)
    expect(update).not.toHaveBeenCalledWith({ bid_date_sent: null })
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(event).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
  })

  it('keeps Mark sent and Date… for a packet with no send', async () => {
    open([sibling])
    await screen.findByRole('button', { name: 'Mark sent' })
    expect(screen.queryByRole('button', { name: /Sent date for Birch/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Date…/ }))
    expect(input().value).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
  })

  it('records a corrected legacy date on that packet alone', async () => {
    open([])
    await edit()
    answers(ok(null), ok([...changed, day('d', revised)]), ok([{ id: 'sample', bid_date_sent: revised }]))
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(revised))
    expect(insert.mock.calls[0]?.[0]).toEqual(['b', 'c', 'd'].map((id) => expect.objectContaining({ bid_version_id: id, sent_on: revised })))
    expect(mock.lane).toHaveBeenCalledTimes(1)
  })

  it.each(['legacy', 'unsent'])('requires a fresh read after an unconfirmed %s insert, never another insert on retry', async (kind) => {
    const legacy = kind === 'legacy'
    open(legacy ? [] : [sibling])
    if (legacy) await edit()
    else {
      fireEvent.click(await screen.findByRole('button', { name: /Date…/ }))
      fireEvent.change(input(), { target: { value: revised } })
    }
    const after = [...(legacy ? [] : [sibling]), ...changed, day('d', revised)]
    if (legacy) answers(ok(null), refused)
    else answers(ok(null), ok(after), ok([]))
    fireEvent.click(screen.getByRole('button', { name: legacy ? 'Keep' : 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Reopen the bid')
    expect(screen.queryByRole('button', { name: /Mark sent|Date…|Keep|Save/ })).toBeNull()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.lane).not.toHaveBeenCalled()
    cleanup()
    open(after)
    expect((await press()).textContent).toBe(revised)
    expect(insert).toHaveBeenCalledTimes(1)
  })

  it('does not repeat Mark sent after an insert and an empty refresh', async () => {
    open([sibling])
    const mark = await screen.findByRole('button', { name: 'Mark sent' })
    answers(ok(null), ok([]))
    fireEvent.click(mark)
    await screen.findByRole('alert')
    expect(screen.queryByRole('button', { name: 'Mark sent' })).toBeNull()
    expect(insert).toHaveBeenCalledTimes(1)
    expect(update).not.toHaveBeenCalled()
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
  })

  it('allows a confirmed empty ledger only after un-sending the last packet', async () => {
    open([sibling])
    const remove = await screen.findByRole('button', { name: 'Un-send…' })
    answers(ok(null), ok([]), ok([{ id: 'sample', bid_date_sent: null }]))
    fireEvent.click(remove)
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(null))
    expect(screen.getByText('Not sent to any GC yet.')).toBeTruthy()
  })

  it('does not treat an unreadable ledger as a legacy date', async () => {
    open([], false, true)
    await screen.findByText(/Could not read the sent dates/)
    expect(screen.queryByRole('button', { name: /Sent date/ })).toBeNull()
  })

  it('leaves the dates plain in a read-only view', async () => {
    open(original, true)
    await screen.findByText('Birch Works')
    expect(screen.queryByRole('button', { name: /Sent date/ })).toBeNull()
  })
})
