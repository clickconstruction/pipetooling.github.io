// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ValuesInPlaceOff } from '../valuesInPlace/ValuesInPlace'
import { BidWindowModal } from './BidWindowModal'
import { BidGcSentPanel } from './BidGcSentPanel'

const mock = vi.hoisted(() => ({ actor: 0, rpc: vi.fn(), parent: vi.fn(), from: vi.fn(), toast: vi.fn(), rollup: vi.fn(), close: vi.fn(), lane: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { rpc: mock.rpc, from: mock.from, auth: { getUser: async () => ({ data: { user: { id: String(mock.actor) } } }) } } }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: String(mock.actor) }, role: 'estimator' }) }))
vi.mock('../../contexts/ToastContext', async (load) => ({ ...await load<typeof import('../../contexts/ToastContext')>(), useToastContext: () => ({ showToast: mock.toast }) }))
vi.mock('../../contexts/ConfirmDialogContext', async (load) => ({
  ...await load<typeof import('../../contexts/ConfirmDialogContext')>(), useConfirmDialog: () => async () => true,
}))
vi.mock('../../lib/bids/bidSentTelemetry', () => ({ recordBidSentLane: mock.lane }))
vi.mock('../../lib/fetchBidForPreview', () => ({ fetchBidForPreview: async () => ({ bid: null, error: null }) }))
vi.mock('./BidPreviewModal', () => ({ BidPreviewModal: () => null }))
vi.mock('./BidBoardGcRows', () => ({ undoneToast: vi.fn() }))
vi.mock('../../lib/bids/gcPacketOutcome', () => ({}))

const day = (version: string, sent_on: string, id = 'send-' + version) => ({ id, bid_version_id: version, sent_on, value: null })
const first = '2026-11-04'
const latest = '2026-11-08'
const revised = '2026-11-12'
const changed = [day('b', revised), day('c', revised)]
const sibling = day('a', first)
const prior = day('b', '2026-11-06', 'prior-b')
const inserted = [...changed, day('d', revised)]
const original = [sibling, prior, day('b', latest), day('c', latest), day('d', '2026-11-07')]
const moved = [sibling, prior, ...changed, day('d', '2026-11-07')]
const versions = ['a', 'b', 'c', 'd'].map((id) => ({ id, customer_id: id === 'a' ? null : 'birch', name: id }))
const error = { code: '42501', message: 'Access denied' }
const ok = (data: unknown) => ({ data, error: null, count: Array.isArray(data) ? data.length : null })
const refused = { data: null, error }
const update = vi.fn()
const insert = vi.fn()
const removeSends = vi.fn()
const filter = vi.fn()
const event = vi.fn()

// Queue a reply for each table call. The same query object records the update filters and returned columns.
function reply(result: unknown) {
  const query = {
    eq: filter, in: filter, select: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    update, insert, delete: removeSends, then: (resolve: (value: unknown) => void) => resolve(result),
  }
  return query
}

beforeEach(() => {
  mock.actor++ // Each case starts with a separate board session.
  vi.clearAllMocks()
  mock.from.mockReset()
  mock.rpc.mockReset()
  update.mockReturnThis()
  insert.mockReturnThis()
  removeSends.mockReturnThis()
  filter.mockReturnThis()
  window.addEventListener('bid-version-sends-changed', event)
})
afterEach(() => {
  window.removeEventListener('bid-version-sends-changed', event)
  cleanup()
})

function open(sends = original, off = false, readFailed = false, bidDate: string | null = first, rows = versions, originalDay: string | null = null, snapshot = bidDate, bidId = 'sample') {
  const responses: Record<string, unknown> = {
    bids: [{ id: bidId, bid_date_sent: bidDate, bid_original_sent_on: originalDay }],
    bid_versions: rows,
    bid_version_sends: sends,
    bid_gc_recipients: [{ customer_id: 'shared', customers: { name: 'Grove Works' } }],
    bids_submission_entries: [],
    customers: [{ id: 'birch', name: 'Birch Works' }],
  }
  mock.from.mockImplementation((table: string) => reply(readFailed && table === 'bid_version_sends' ? refused : ok(responses[table])))
  renderWithProviders(
    <BidWindowModal bidId={bidId} onRequestClose={mock.close} onNavigateToBidsTab={vi.fn()}>
      <ValuesInPlaceOff off={off}>
        <BidGcSentPanel bidId={bidId} ownGcName="Fern Works" currentBidDateSent={snapshot} onParentRead={mock.parent} onRollupDateChanged={mock.rollup} />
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
  mock.from.mockClear()
  mock.rpc.mockResolvedValueOnce(results[0])
  for (const result of results.slice(1)) mock.from.mockReturnValueOnce(reply(result))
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

  it('switching between sent and unsent editors cancels the old draft without a write', async () => {
    open([sibling])
    const fern = await press('Fern')
    fireEvent.click(fern)
    const fernDate = screen.getByLabelText('Sent date for Fern Works')
    fireEvent.change(fernDate, { target: { value: revised } })
    fireEvent.click(screen.getByRole('button', { name: /Date…/ }))
    expect(document.activeElement).toBe(input())
    expect((await press('Fern')).textContent).toBe(first)
    fireEvent.change(input(), { target: { value: revised } })
    fireEvent.click(await press('Fern'))
    const reopened = screen.getByLabelText('Sent date for Fern Works') as HTMLInputElement
    expect(document.activeElement).toBe(reopened)
    expect(reopened.value).toBe(first)
    expect(screen.queryByLabelText('Sent date for Birch Works')).toBeNull()
    fireEvent.keyDown(reopened, { key: 'Escape' })
    expect(document.activeElement).toBe(await press('Fern'))
    expect(mock.close).not.toHaveBeenCalled()
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it('keeps a later date on the targeted versions only and leaves the earliest send alone', async () => {
    open()
    await edit()
    answers(ok(changed), ok(moved), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: first }]))
    fireEvent.keyDown(input(), { key: 'Enter' })
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(first))
    expect(mock.from.mock.calls).toEqual([['bid_version_sends'], ['bids'], ['bid_versions']])
    expect(mock.rpc).toHaveBeenCalledWith('change_gc_packet_sent_on', expect.objectContaining({
      p_bid: 'sample', p_gc: 'birch', p_versions: ['b', 'c', 'd'], p_previous: latest,
      p_action: 'edit', p_day: revised, p_before: original.map((r) => [r.id, r.bid_version_id, r.sent_on]).sort(),
    }))
    expect(update).not.toHaveBeenCalled()
    expect((await press()).textContent).toBe(revised)
    expect(document.activeElement).toBe(await press())
    expect((await press('Fern')).textContent).toBe(first)
    expect(event).toHaveBeenCalledTimes(1)
    expect(mock.toast).toHaveBeenCalledWith(expect.stringContaining('Birch Works'), 'success')
  })

  it('cannot substitute a second send on the same version and day for an older record', async () => {
    const repeat = day('b', prior.sent_on, 'another-b')
    open([...original, repeat])
    await edit()
    answers(ok(changed), ok([...moved, day('b', prior.sent_on, 'unexpected-b')]))
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Check the saved dates')
    expect(update).not.toHaveBeenCalled()
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(event).not.toHaveBeenCalled()
  })

  it('uses the new earliest day if the first packet moves behind a sibling’s older send', async () => {
    open()
    fireEvent.click(await press('Fern'))
    fireEvent.change(screen.getByLabelText('Sent date for Fern Works'), { target: { value: revised } })
    const row = day('a', revised)
    answers(ok([row]), ok([row, ...original.slice(1)]), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: prior.sent_on }]))
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(prior.sent_on))
    expect((await press()).textContent).toBe(latest)
  })

  it.each([
    ['refusal', refused, /permission/],
    ['invalid date', { data: null, error: { code: '22008', message: 'Invalid day' } }, /Invalid day/],
  ] as const)('preserves the draft and restores focus on %s so Escape only closes the field', async (_, response, why) => {
    open()
    await edit()
    answers(response)
    const keep = screen.getByRole('button', { name: 'Keep' })
    keep.focus()
    fireEvent.click(keep)
    keep.blur() // Browsers drop focus when Keep becomes disabled during the write.
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(why)
    expect(alert.textContent).not.toMatch(/reopen/i)
    expect(input().value).toBe(revised)
    await waitFor(() => expect(document.activeElement).toBe(input()))
    expect(keep.hasAttribute('disabled')).toBe(false)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(event).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(mock.close).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(await press())
    expect((await press()).textContent).toBe(latest)
    expect((await press('Fern')).textContent).toBe(first)
  })

  it('can retry a rejected draft and confirm both the new date and the original first send', async () => {
    open()
    await edit()
    mock.rpc.mockResolvedValueOnce(refused)
    answers(ok(changed), ok(moved), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: first }]))
    fireEvent.keyDown(input(), { key: 'Enter' })
    await screen.findByRole('alert')
    fireEvent.keyDown(input(), { key: 'Enter' })
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(first))
    expect((await press()).textContent).toBe(revised)
    expect((await press('Fern')).textContent).toBe(first)
    expect(event).toHaveBeenCalledTimes(1)
    expect(insert).not.toHaveBeenCalled()
  })

  it.each([
    ['lost reply', [{ data: null, error: { code: '', message: 'Failed to fetch' }, status: 0 }]],
    ['missing write acknowledgement', [ok([])]],
    ['server detected a stale packet', [{ data: null, error: { code: 'PT409', message: 'Stale' } }]],
    ['missing reply', [ok(null)]], ['partial update', [ok(changed.slice(0, 1))]],
    ['wrong updated record', [ok([day('b', revised, 'prior-b'), changed[1]])]],
    ['changed sibling date', [ok(changed), ok([day('a', revised), ...moved.slice(1)])]],
    ['different history record', [ok(changed), ok(moved.map((r) => r === prior ? { ...r, id: 'replacement' } : r))]],
    ['duplicate ID replacing older history', [ok(changed), ok(moved.map((r) => r === prior ? changed[0] : r))]],
    ['wrong changed record', [ok(changed), ok(moved.map((r) => r === changed[0] ? { ...r, id: 'replacement' } : r))]],
    ['capped refresh', [ok(changed), { ...ok(moved), count: moved.length + 1 }]],
    ['unknown total', [ok(changed), { ...ok(moved), count: null }]],
    ['unexpected additional send', [ok(changed), ok([...moved, day('b', first, 'other')])]],
    ['read failed', [ok(changed), refused]], ['empty refresh', [ok(changed), ok([])]],
    ['unchanged refresh', [ok(changed), ok(original)]], ['rollup refused', [ok(changed), ok(moved), ok([])]],
    ['rollup failed', [ok(changed), ok(moved), refused]],
    ['reassigned version', [ok(changed), ok(moved), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: first }]), ok(versions.map((v) => v.id === 'd' ? { ...v, customer_id: null } : v))]],
    ['missing version for a saved send', [ok(changed), ok(moved), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: first }]), ok(versions.filter((v) => v.id !== 'c'))]],
    ['truncated packet', [ok(changed), ok(moved), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: first }]), ok(versions.slice(0, 3))]],
    ['wrong bid confirmed', [ok(changed), ok(moved), ok([{ id: 'another', bid_date_sent: first }])]],
    ['wrong first date', [ok(changed), ok(moved), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: revised }])]],
  ] as const)('requires a fresh read without false success on %s', async (_, results) => {
    open()
    await edit()
    answers(...results)
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Check the saved dates')
    expect(screen.queryByRole('button', { name: /Keep|Sent date|Mark sent|Un-send/ })).toBeNull()
    expect(screen.queryByLabelText('Sent date for Birch Works')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('alert'))
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    if (results.length < 3) expect(update).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalledWith({ bid_date_sent: null })
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(event).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
    cleanup()
    open(moved)
    expect((await press()).textContent).toBe(revised)
    expect((await press('Fern')).textContent).toBe(first)
    expect(insert).not.toHaveBeenCalled()
  })

  it('keeps Mark sent and Date… for a packet with no send', async () => {
    open([sibling])
    await screen.findByRole('button', { name: 'Mark sent' })
    expect(screen.queryByRole('button', { name: /Sent date for Birch/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Date…/ }))
    expect(input().value).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
  })

  it.each([false, true])('protects the bid-wide date even when Birch was added later (%s)', async (later) => {
    const rows = versions.map((v) => later && v.customer_id ? { ...v, created_at: '2026-11-09T18:00:00Z' } : v)
    open([], false, false, first, rows)
    await screen.findByText(/The original date has no separate GC record/)
    expect(screen.getByText(/First sent/).textContent).toContain(first)
    expect(screen.queryAllByRole('button', { name: /Mark sent|Date…/ })).toHaveLength(later ? 2 : 0)
    expect(mock.rpc).not.toHaveBeenCalled()
    for (const name of ['Fern Works', 'Birch Works', 'Grove Works']) {
      const row = screen.getByText(name).parentElement!
      if (later && name === 'Birch Works') expect(row.textContent).toContain('not sent')
      else {
        expect(row.textContent).toContain('bid date ' + first)
        fireEvent.click(row.querySelector('[data-value="worked-out"]')!)
      }
    }
    expect(screen.queryByRole('button', { name: /Sent date|Un-send|Keep/ })).toBeNull()
    expect(screen.queryByLabelText(/Sent date/)).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Won' })).toHaveLength(2)
    expect(update).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
    expect(removeSends).not.toHaveBeenCalled()
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.lane).not.toHaveBeenCalled()
    expect(event).not.toHaveBeenCalled()
  })

  it('refuses a truncated initial packet before any action', async () => {
    mock.from.mockReturnValueOnce(reply({ ...ok(versions.slice(0, 2)), count: 3 }))
    open([sibling])
    await screen.findByRole('alert')
    expect(screen.queryByRole('button', { name: /Mark sent|Date…/ })).toBeNull()
    expect(mock.rpc).not.toHaveBeenCalled()
  })

  it('keeps a bid-only date on file when a later packet records its first send', async () => {
    const rows = versions.map((v) => ({ ...v, created_at: v.customer_id ? '2026-11-08T16:00:00Z' : null }))
    open([], false, false, first, rows)
    fireEvent.click(await screen.findByRole('button', { name: /Date…/ }))
    fireEvent.change(input(), { target: { value: revised } })
    answers(ok(inserted), ok(inserted), ok([{ id: 'sample', bid_date_sent: first, bid_original_sent_on: first }]))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(first))
    expect((await press()).textContent).toBe(revised)
    expect(screen.getByText('Fern Works').parentElement?.textContent).toContain('bid date ' + first)
    expect(screen.queryByRole('button', { name: /Sent date for Fern/ })).toBeNull()
  })

  it('keeps Nov 1 independently of the Nov 4 sibling and moves the earliest day both ways', async () => {
    const originalDay = '2026-11-01'
    const earlier = '2026-10-30'
    open(original, false, false, originalDay, versions, originalDay, latest)
    await edit(earlier)
    expect(mock.parent).toHaveBeenCalledWith(originalDay)
    const early = changed.map((r) => ({ ...r, sent_on: earlier }))
    answers(ok(early), ok([sibling, prior, ...early, moved[4]]), ok([{ id: 'sample', bid_original_sent_on: originalDay, bid_date_sent: earlier }]))
    fireEvent.keyDown(input(), { key: 'Enter' })
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(earlier))
    expect((await press('Fern')).textContent).toBe(first)
    // Birch's next latest recorded day is now Nov 7. No historical send was overwritten.
    expect((await press()).textContent).toBe('2026-11-07')
  })

  it.each([null, revised])('holds a conflicting bid date (%s) for review without writing', async (date) => {
    open([sibling], false, false, date)
    expect((await screen.findByRole('alert')).textContent).toContain('history disagree')
    expect(screen.queryByRole('button', { name: /Sent date|Date…|Mark sent|Un-send/ })).toBeNull()
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(mock.parent).not.toHaveBeenCalled()
  })

  it('rejects an exact-count list missing the only sent Birch version on load and recovery', async () => {
    open([sibling, day('c', latest)], false, false, first, versions.filter((v) => v.id !== 'c'))
    for (let i = 0; i < 2; i++) {
      const check = await screen.findByRole('button', { name: 'Check sent dates' })
      expect(screen.queryByText('not sent')).toBeNull()
      expect(screen.queryByRole('button', { name: /Sent date|Date…|Mark sent|Un-send|Won|Lost/ })).toBeNull()
      if (!i) fireEvent.click(check)
    }
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(event).not.toHaveBeenCalled()
  })

  it('recovers an ambiguous write in place using saved dates, without replaying or announcing success', async () => {
    open()
    await edit()
    answers(ok(null))
    fireEvent.keyDown(input(), { key: 'Enter' })
    const retry = await screen.findByRole('button', { name: 'Check sent dates' })
    expect(document.activeElement).toBe(screen.getByRole('alert'))
    mock.from.mockReturnValueOnce(reply(ok(versions))).mockReturnValueOnce(reply(ok(moved)))
      .mockReturnValueOnce(reply(ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: first }])))
    expect(event).not.toHaveBeenCalled()
    fireEvent.click(retry)
    expect((await press()).textContent).toBe(revised)
    expect(event).toHaveBeenCalledTimes(1) // same bid IDs and first date, new Birch date
    expect(mock.parent).toHaveBeenCalledWith(first)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
    expect(mock.close).not.toHaveBeenCalled()
  })

  it.each([first, '2026-10-30'])('refreshes the board once when reopening an uncertain change with first date %s', async (date) => {
    const saved = date === first ? moved : [sibling, prior, day('b', date), day('c', date), original[4]!]
    open()
    await edit(date === first ? revised : date)
    answers(ok(null))
    fireEvent.keyDown(input(), { key: 'Enter' })
    await screen.findByRole('alert')
    cleanup()

    open(original, false, false, first, versions, null, first, 'another-bid')
    await press()
    cleanup()
    open(saved, false, true, date, versions, null, first)
    await screen.findByRole('alert')
    cleanup()
    expect(event).not.toHaveBeenCalled()
    expect(mock.parent).not.toHaveBeenCalled()

    open(saved, false, false, date, versions, null, first)
    expect((await press()).textContent).toBe(date === first ? revised : '2026-11-07')
    expect(mock.parent).toHaveBeenCalledWith(date)
    expect(event).toHaveBeenCalledTimes(1)
    cleanup()
    open(saved, false, false, date)
    await press()
    expect(event).toHaveBeenCalledTimes(1)
    expect(mock.parent).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
  })

  it('records a genuine first send when there is no previous bid date or history', async () => {
    open([], false, false, null)
    const dates = await screen.findAllByRole('button', { name: /Date…/ })
    expect(dates).toHaveLength(2)
    fireEvent.click(dates[1]!)
    fireEvent.change(input(), { target: { value: revised } })
    answers(ok(inserted), ok(inserted), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: revised }]))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(revised))
    expect(mock.rpc).toHaveBeenCalledWith('change_gc_packet_sent_on', expect.objectContaining({ p_action: 'insert', p_versions: ['b', 'c', 'd'], p_day: revised }))
    expect(mock.lane).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(await press())
    expect(screen.getByText('Fern Works').parentElement?.textContent).toContain('not sent')
  })

  it.each(['Cancel', 'Escape'])('returns focus to the right unsent Date… after %s', async (action) => {
    open([], false, false, null)
    const dates = await screen.findAllByRole('button', { name: /Date…/ })
    fireEvent.click(dates[1]!)
    if (action === 'Escape') fireEvent.keyDown(input(), { key: 'Escape' })
    else fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(screen.getAllByRole('button', { name: /Date…/ })[1])
    expect(mock.close).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
  })

  it.each(['Save', 'Keep'])('holds the editor during %s even if focus falls back to the page', async (label) => {
    const adding = label === 'Save'
    if (adding) {
      open([sibling])
      fireEvent.click(await screen.findByRole('button', { name: /Date…/ }))
      fireEvent.change(input(), { target: { value: revised } })
    } else {
      open()
      await edit()
    }
    let release!: (result: unknown) => void
    const pending = new Promise((resolve) => { release = resolve })
    answers(pending, ok(adding ? [...inserted, sibling] : [...moved].reverse()), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: first }]))
    fireEvent.click(screen.getByRole('button', { name: label }))
    await waitFor(() => expect(mock.rpc).toHaveBeenCalledTimes(1))
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    expect(cancel.hasAttribute('disabled')).toBe(true)
    fireEvent.click(cancel)
    fireEvent.keyDown(input(), { key: 'Escape' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Bid window' }), { key: 'Escape' })
    expect(mock.close).not.toHaveBeenCalled()
    expect(input().value).toBe(revised)
    expect(mock.rollup).not.toHaveBeenCalled()
    release(ok(adding ? inserted : changed))
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(first))
    expect(document.activeElement).toBe(await press())
    expect((await press('Fern')).textContent).toBe(first)
    expect(event).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(mock.close).toHaveBeenCalledTimes(1)
  })

  it('preserves the unsent draft on refusal and Escape leaves the bid window open', async () => {
    open([sibling])
    fireEvent.click(await screen.findByRole('button', { name: /Date…/ }))
    fireEvent.change(input(), { target: { value: revised } })
    answers(refused)
    const save = screen.getByRole('button', { name: 'Save' })
    save.focus()
    fireEvent.click(save)
    await waitFor(() => expect(mock.toast).toHaveBeenCalledWith(expect.stringMatching(/permission/), 'error'))
    expect(document.activeElement).toBe(input())
    expect(input().value).toBe(revised)
    fireEvent.keyDown(input(), { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Date…/ }))
    expect(mock.close).not.toHaveBeenCalled()
    expect((await press('Fern')).textContent).toBe(first)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rollup).not.toHaveBeenCalled()
  })

  it.each(['refresh', 'rollup'])('blocks another insert until a fresh read after failed %s', async (kind) => {
    open([sibling])
    fireEvent.click(await screen.findByRole('button', { name: /Date…/ }))
    fireEvent.change(input(), { target: { value: revised } })
    const after = [sibling, ...inserted]
    if (kind === 'refresh') answers(ok(inserted), refused)
    else answers(ok(inserted), ok(after), ok([]))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Check the saved dates')
    expect(screen.queryByRole('button', { name: /Mark sent|Date…|Keep|Save/ })).toBeNull()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.lane).not.toHaveBeenCalled()
    cleanup()
    open(after)
    expect((await press()).textContent).toBe(revised)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['missing Fern despite all three Birch rows', [ok(inserted), ok(inserted)]],
    ['missing Fern replaced by another row', [ok(inserted), ok([...inserted, day('a', first, 'replacement')])]],
    ['another insert with the same version and date', [ok(inserted), ok([sibling, ...changed, day('d', revised, 'different')])]],
    ['incomplete insert response', [ok(changed)]],
    ['missing insert response', [ok(null)]],
  ] as const)('requires a fresh read before any rollup on %s', async (_, results) => {
    open([sibling])
    fireEvent.click(await screen.findByRole('button', { name: /Date…/ }))
    fireEvent.change(input(), { target: { value: revised } })
    answers(...results)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Check the saved dates')
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(update).not.toHaveBeenCalled()
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
    expect(mock.lane).not.toHaveBeenCalled()
    expect(event).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Mark sent|Date…|Save|Keep/ })).toBeNull()
  })

  it('does not repeat Mark sent after an insert and an empty refresh', async () => {
    open([sibling])
    const mark = await screen.findByRole('button', { name: 'Mark sent' })
    const today = todayYmdInAppTz()
    answers(ok(['b', 'c', 'd'].map((v) => day(v, today))), ok([]))
    fireEvent.click(mark)
    await screen.findByRole('alert')
    expect(screen.queryByRole('button', { name: 'Mark sent' })).toBeNull()
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    expect(update).not.toHaveBeenCalled()
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
  })

  it('blocks another un-send when the delete response is lost', async () => {
    open([sibling])
    const remove = await screen.findByRole('button', { name: 'Un-send…' })
    answers({ data: null, error: { code: '', message: 'Failed to fetch' }, status: 0 })
    fireEvent.click(remove)
    expect((await screen.findByRole('alert')).textContent).toContain('Check the saved dates')
    expect(screen.queryByRole('button', { name: /Un-send|Mark sent|Keep/ })).toBeNull()
    expect(mock.rpc).toHaveBeenCalledWith('change_gc_packet_sent_on', expect.objectContaining({ p_action: 'delete' }))
    expect(update).not.toHaveBeenCalled()
    expect(mock.rollup).not.toHaveBeenCalled()
  })

  it('requires the retained sibling when another packet is removed', async () => {
    open()
    const buttons = await screen.findAllByRole('button', { name: 'Un-send…' })
    answers(ok(original.slice(1)), ok([day('a', revised)]))
    fireEvent.click(buttons[1]!)
    expect((await screen.findByRole('alert')).textContent).toContain('Check the saved dates')
    expect(update).not.toHaveBeenCalled()
    expect(mock.rollup).not.toHaveBeenCalled()
    expect(mock.toast).not.toHaveBeenCalledWith(expect.anything(), 'success')
  })

  it('allows a confirmed empty ledger only after un-sending the last packet', async () => {
    open([sibling])
    const remove = await screen.findByRole('button', { name: 'Un-send…' })
    answers(ok([sibling]), ok([]), ok([{ id: 'sample', bid_original_sent_on: null, bid_date_sent: null }]))
    fireEvent.click(remove)
    await waitFor(() => expect(mock.rollup).toHaveBeenCalledWith(null))
    expect(screen.getByText('Not sent to any GC yet.')).toBeTruthy()
  })

  it('blocks actions on an initial ledger with duplicate history IDs', async () => {
    open([sibling, sibling])
    await screen.findByText(/Could not read the sent dates/)
    expect(screen.queryByRole('button', { name: /Sent date|Mark sent|Un-send/ })).toBeNull()
    expect(update).not.toHaveBeenCalled()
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
