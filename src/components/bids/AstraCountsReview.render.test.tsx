// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { BidCountRow } from '../../types/bids'
import type { AstraRow } from '../../lib/bids/astraFleet'
import { AstraSurfaceContext } from './AstraSurface'
import { AstraCountsReview } from './AstraCountsReview'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))
const open = vi.fn(), openPage = vi.fn(), reload = vi.fn()
const lines = [{ name: 'Lav', count: 3, page: 4, source: 'Detail 01' }]
const review = { state: 'review', enabled: true, event: 'turn', result: { kind: 'draft', lines } }
const slot = { row: 'id', have: 2, stamp: 'v1', changed: true, block: null, decision: null }
const saved = { data: { outcome: 'saved' } }
const response = (item: object) => ({ data: { outcome: 'ready', lines: [item] } })
const rows = [{ id: 'id', count: 2, fixture: 'Lav' }] as BidCountRow[]
function show(mine = true, counts = rows) {
  return renderWithProviders(<AstraSurfaceContext.Provider value={{
    identity: 'me', line: () => null, row: () => ({ mine, state: 'review' } as AstraRow),
    open, summary: null, board: null, console: null,
  }}>
    <AstraCountsReview bid="bid" version={null} rows={counts} openPage={openPage} reload={reload} />
  </AstraSurfaceContext.Provider>)
}

beforeEach(() => {
  rpc.mockReset()
  vi.clearAllMocks()
})

it('leaves the manual worksheet alone for an unassigned user', async () => {
  show(false)
  await settle()
  expect(rpc).not.toHaveBeenCalled()
  expect(screen.queryByText(/Astra/)).toBeNull()
})

it('requires a click to request work and resumes the displayed question', async () => {
  rpc.mockResolvedValueOnce({ data: { state: 'ready', enabled: true } })
    .mockResolvedValueOnce({ data: { state: 'waiting', event: 'ask', result: { kind: 'question', question: 'Include the alternate?' } } })
    .mockResolvedValueOnce({ data: { state: 'queued', enabled: true, event: 'reply' } })
  show()
  const ask = await screen.findByText('Ask Astra to bid')
  expect(rpc).toHaveBeenCalledTimes(1)
  fireEvent.click(ask)
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Base only' } })
  fireEvent.click(screen.getByText('Answer and resume'))
  await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astra_bid',
    { p_bid: 'bid', p_action: 'answer', p_event: 'ask', p_answer: 'Base only' }))
})

it('compares without approving, opens the source, applies by stamp and refreshes Counts', async () => {
  rpc.mockResolvedValueOnce({ data: review }).mockResolvedValueOnce(response(slot))
    .mockResolvedValueOnce(saved).mockResolvedValueOnce(response({ ...slot, have: 3, decision: 'apply' }))
  show()
  fireEvent.click(await screen.findByText('PDF page 4'))
  expect(openPage).toHaveBeenCalledWith(4)
  expect(screen.getByText(/Edited since/)).toBeTruthy()
  fireEvent.click(screen.getByText('Hide review'))
  expect(screen.queryByText('Keep my 2')).toBeNull()
  fireEvent.click(screen.getByText('Show review'))
  fireEvent.click(screen.getByText('View full draft'))
  expect(open).toHaveBeenCalledWith('bid')
  expect(rpc).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByText('Use 3 in Counts'))
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
  expect(rpc).toHaveBeenNthCalledWith(3, 'astra_counts', {
    p_bid: 'bid', p_event: 'turn', p_version: null, p_line: 0, p_action: 'apply', p_stamp: 'v1',
  })
  expect(rpc.mock.calls.some(([, x]) => x.p_action === 'approve')).toBe(false)
})

it('asks for explicit consent before adding a new fixture and handles linked work on undo', async () => {
  rpc.mockResolvedValueOnce({ data: review }).mockResolvedValueOnce(response({ ...slot, have: null, row: null }))
  const mounted = show(true, [])
  expect(await screen.findByText('Add 3 to Counts')).toBeTruthy()
  expect(reload).not.toHaveBeenCalled()
  mounted.unmount()
  const applied = response({ ...slot, have: 3, decision: 'apply' })
  rpc.mockResolvedValueOnce({ data: review }).mockResolvedValueOnce(applied)
    .mockResolvedValueOnce({ data: { outcome: 'attached' } }).mockResolvedValueOnce(applied)
  show(true, rows.map(row => ({ ...row, count: 3 })))
  fireEvent.click(await screen.findByText('Undo'))
  expect((await screen.findByRole('alert')).textContent).toContain('linked work')
  expect(rpc.mock.calls[4]?.[1]?.p_action).toBe('undo')
})

it('never offers a quantity change when the plans have changed', async () => {
  rpc.mockResolvedValueOnce({ data: { state: 'stale', enabled: true, event: 'old' } })
  show()
  expect(await screen.findByText(/Earlier choices/)).toBeTruthy()
  expect(screen.queryByText(/in Counts$/)).toBeNull()
  expect(rpc).toHaveBeenCalledTimes(1)
})

it('can hide a visible automatic comparison from Counts without requesting a fresh run', async () => {
  rpc.mockResolvedValueOnce({ data: { ...review, visibility: 'beside' } })
    .mockResolvedValueOnce(response(slot))
    .mockResolvedValueOnce({ data: { state: 'review', event: 'turn', enabled: false, visibility: 'end' } })
  show()
  await screen.findByText('Lav')
  fireEvent.click(screen.getByRole('button', { name: 'Show me at the end' }))
  await screen.findByText(/draft is hidden/)
  expect(screen.queryByText('Lav')).toBeNull()
  expect(rpc).toHaveBeenLastCalledWith('astra_bid',
    { p_bid: 'bid', p_action: 'visibility', p_event: 'turn', p_answer: 'end' })
})

const cited = { ...review.result, planDigest: 'a'.repeat(64), lines: [{ ...lines[0], links: [
  { role: 'description', page: 2, source: 'P6 L1' },
  { role: 'installation', page: 7, source: 'P9 Detail 3' },
] }] }

it('keeps all source pages when the estimator accepts a count', async () => {
  rpc.mockResolvedValueOnce({ data: { ...review, result: cited } })
    .mockResolvedValueOnce(response({ ...slot, have: 3, decision: 'apply' }))
  show(true, rows.map(row => ({ ...row, count: 3 })))
  expect(await screen.findByRole('button', { name: /Quantity · PDF page 4/ })).toBeTruthy()
  await screen.findByText('Undo')
  expect(screen.getByRole('button', { name: /Description · PDF page 2 · P6 L1/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: /Installation detail · PDF page 7 · P9 Detail 3/ })).toBeTruthy()
})

it.each(['beside','later','end'])('only exposes an assisted checkpoint in Counts (%s)', async visibility => {
  rpc.mockResolvedValueOnce({ data: { ...review, state: 'held', result: null, checkpoint: cited, visibility } })
  show()
  await screen.findByText('Refresh')
  expect(!!screen.queryByText('Saved counts and plan sources')).toBe(visibility === 'beside')
})

it('filters plan findings without changing the worksheet index and keeps them after acceptance', async () => {
  const flagged = { ...cited.lines[0], planCheck: { comparison: 'P1 L1 and P6 L1', discrepancy: 'P6 shows four.',
    priority: { discrepancy: 'resolve', missing: 'talk', cost: 'cost' }, missing: 'Verify rough-in.', cost: 'Confirm P9 carrier allowance.' } }
  const result = { ...cited, lines: [{ ...lines[0], name: 'Other fixture' }, flagged] }
  const applied = { ...slot, have: 3, decision: 'apply' }
  rpc.mockResolvedValueOnce({ data: { ...review, result } })
    .mockResolvedValueOnce({ data: { outcome: 'ready', lines: [{ ...slot, row: null, have: null }, applied] } })
    .mockResolvedValueOnce(saved).mockResolvedValueOnce(response(slot))
  show(true, rows.map(row => ({ ...row, count: 3 })))
  await screen.findByText('Other fixture')
  expect(screen.getByText('Open the page links to compare manually. Astra has no saved comparison.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Resolve before pricing 1' }))
  expect(screen.queryByText('Other fixture')).toBeNull()
  fireEvent.click(screen.getByLabelText('Plan flags only'))
  expect(screen.queryByText('Other fixture')).toBeNull()
  for (const label of ['Plan check','Discrepancy','Missing detail','Cost note','Resolve before pricing','Potential additional cost','Supplier or customer talking point']) {
    expect(screen.getByText(label, { selector: 'strong' })).toBeTruthy()
  }
  expect(screen.getByText(/Confirm P9 carrier allowance/)).toBeTruthy()
  fireEvent.click(screen.getByText('Undo'))
  await waitFor(() => expect(rpc).toHaveBeenCalledWith('astra_counts', expect.objectContaining({ p_line: 1, p_action: 'undo' })))
})

it('filters a saved assisted checkpoint by priority without suppressing other notes on the fixture', async () => {
  const checkpoint = { ...cited, lines: [
    { ...cited.lines[0], name: 'Basin', planCheck: { cost: 'Normal fitting.', priority: { cost: 'talk' } } },
    { ...cited.lines[0], name: 'Drain', planCheck: { missing: 'Which size?', cost: 'Confirm coupling.',
      priority: { missing: 'resolve', cost: 'talk' } } },
  ] }
  rpc.mockResolvedValueOnce({ data: { ...review, state: 'held', result: null, checkpoint, visibility: 'beside' } })
  show()
  fireEvent.click(await screen.findByText('Saved counts and plan sources'))
  fireEvent.click(screen.getByRole('button', { name: 'Resolve before pricing 1' }))
  expect(screen.queryByText(/Normal fitting/)).toBeNull()
  expect(screen.getByText(/Confirm coupling/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'All priorities' }))
  expect(screen.getByText(/Normal fitting/)).toBeTruthy()
})
