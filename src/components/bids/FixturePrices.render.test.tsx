// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { FunctionsHttpError } from '@supabase/functions-js'
import type { BidCountRow } from '../../types/bids'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { FixturePrices } from './FixturePrices'
const { rpc, invoke, from } = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn(), from: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { rpc, functions: { invoke }, from } }))
vi.mock('../../hooks/useAuth', () => ({ useOptionalAuth: () => ({ user: { id: 'me' }, role: 'estimator' }) }))
vi.mock('../../hooks/usePlanPages', () => ({
  usePlanPages: () => ({
    state: { kind: 'ready', pages: [{ text: 'PLUMBING FIXTURE SCHEDULE F-1 Faucet Delta 501LF-HDF' }] },
  }),
}))
vi.mock('./PlugInScheduleModal', () => ({
  PlugInScheduleModal: ({ initialText }: { initialText: string }) => <pre>{initialText}</pre>,
}))
const onSaved = vi.fn()
function mount(owner = 'me') {
  const bid = {
    id: 'bid',
    project_name: 'Synthetic',
    materials_model: 'rough',
    estimator_id: owner,
  } as BidWithBuilder
  const counts = [{ id: 'a', plan_tag: 'F-1', count: 4, fixture: 'Faucet' }] as BidCountRow[]
  render(<FixturePrices bid={bid} version={null} counts={counts} onSaved={onSaved} />)
}
beforeEach(() => {
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  from.mockImplementation((t) => {
    const data =
      t === 'bid_specified_products'
        ? [
            {
              id: 'p',
              tag: 'F-1',
              manufacturer: 'Delta',
              model: '501LF-HDF',
              confirmed_at: 'now',
              updated_at: 'stamp',
            },
          ]
        : [true, false].map((available, i) => ({
            id: 'offer' + i,
            product_stamp: 'stamp',
            version_id: null,
            url: 'https://example.invalid/' + i,
            cents: 9699,
            available,
            seller: 'Store ' + i,
            checked: new Date().toISOString(),
            evidence: 'Exact SKU',
          }))
    const q = { select: () => q, eq: () => q, filter: () => q, order: () => Promise.resolve({ data, error: null }) }
    return q
  })
  rpc.mockResolvedValue({ data: { line: 'id', part: 'part', price: 'price', sequence: 1 }, error: null })
  invoke.mockResolvedValue({ data: { count: 1, failed: [] }, error: null })
})
afterEach(cleanup)
it('stays closed for other owners', () => {
  mount('someone-else')
  expect(screen.queryByText('Fixture prices')).toBeNull()
  expect(from).not.toHaveBeenCalled()
})
it('passes candidate plan rows to the schedule editor for confirmation', async () => {
  mount()
  fireEvent.click(screen.getByText('Fixture prices'))
  await screen.findByText('Store 0')
  fireEvent.click(screen.getByText('Review fixture schedule'))
  expect(document.querySelector('pre')?.textContent).toContain('\nF-1 Faucet Delta')
  expect(invoke).not.toHaveBeenCalled()
})
it.each([false, true])('selects only available offers and confirms the save, Parts only %s', async (only) => {
  mount()
  fireEvent.click(screen.getByText('Fixture prices'))
  await screen.findByText('Store 0')
  expect(invoke).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Check 2 online stores'))
  await screen.findByText(/matches this search/)
  expect(invoke).toHaveBeenCalledWith('fixture-price-search', { body: { product: 'p', version: null } })
  expect((screen.getAllByRole('radio')[1] as HTMLInputElement).disabled).toBe(true)
  fireEvent.click(screen.getAllByRole('radio')[0]!)
  if (only) fireEvent.click(screen.getByLabelText('Save to Parts only'))
  const save = screen.getByRole('button', { name: only ? 'Save to Parts' : 'Save to Parts & add to bid' })
  expect((save as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByLabelText(/I checked/))
  fireEvent.click(save)
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  expect(rpc).toHaveBeenCalledWith('choose_fixture_price', {
    p_offer: 'offer0',
    p_row: only ? null : 'a',
    p_version: null,
    p_count: only ? null : 4,
    p_book_only: only,
    p_checked: true,
  })
})
it('keeps an estimator listing in research until chosen', async () => {
  mount()
  fireEvent.click(screen.getByText('Fixture prices'))
  await screen.findByText('Store 0')
  fireEvent.click(screen.getByText('Compare another store'))
  fireEvent.change(screen.getByLabelText('Product link'), { target: { value: 'https://example.invalid/offer' } })
  fireEvent.change(screen.getByLabelText('USD per item'), { target: { value: '76.88' } })
  fireEvent.click(screen.getByText('Add to comparison'))
  await screen.findByText(/Added to the comparison/)
  expect(invoke).toHaveBeenCalledWith('fixture-price-search', {
    body: { product: 'p', version: null, listing: { url: 'https://example.invalid/offer', cents: 7688 } },
  })
  expect(rpc).not.toHaveBeenCalled()
})
it('says why a search was refused', async () => {
  invoke.mockResolvedValue({
    data: null,
    error: new FunctionsHttpError(Response.json({ error: 'Choose an editable version.' }, { status: 403 })),
  })
  mount()
  fireEvent.click(screen.getByText('Fixture prices'))
  await screen.findByText('Store 0')
  fireEvent.click(screen.getByText('Check 2 online stores'))
  await screen.findByText('Choose an editable version.')
})
