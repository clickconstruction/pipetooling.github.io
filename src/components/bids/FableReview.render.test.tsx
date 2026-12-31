// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { FableReview } from './FableReview'
const { rpc, invoke } = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }))
vi.mock('../../lib/supabase', () => ({
  supabase: { rpc, functions: { invoke } },
}))
it('asks before a paid request and sends only identifiers to the estimator', async () => {
  rpc.mockResolvedValue({
    data: { state: 'available', event: 'event-one' },
    error: null,
  })
  invoke.mockResolvedValue({ data: { state: 'running' }, error: null })
  const v = renderWithProviders(<FableReview bid="id" value={31500} />)
  fireEvent.click(await screen.findByText('Ask Fable too'))
  expect(invoke).not.toHaveBeenCalled()
  expect(screen.getByText(/30-day retention/)).toBeTruthy()
  fireEvent.click(screen.getByText('Request Fable'))
  await waitFor(() =>
    expect(invoke).toHaveBeenCalledWith('fable-estimate', {
      body: { bid: 'id', event: 'event-one', action: 'add', job: undefined },
    }),
  )
  v.unmount()
})
it('keeps drafts and totals out of an unavailable review', async () => {
  rpc.mockResolvedValue({ data: null, error: null })
  const v = renderWithProviders(<FableReview bid="elsewhere" value={31500} />)
  await waitFor(() => expect(rpc).toHaveBeenCalledWith('fable_bid', { p_bid: 'elsewhere' }))
  expect(screen.queryByText('Ask Fable too')).toBeNull()
  v.unmount()
})
it('labels an automatic Extra High run without offering another request', async () => {
  rpc.mockResolvedValue({
    data: { state: 'running', automatic: true, astraState: 'waiting' },
    error: null,
  })
  const v = renderWithProviders(<FableReview bid="auto" value={null} />)
  expect(await screen.findByText(/started automatically · Extra High/)).toBeTruthy()
  expect(screen.queryByText('Ask Fable too')).toBeNull()
  v.unmount()
})
it('shows a quote hold with measured quantities but no completed total', async () => {
  const x = {
    item: 'Tempering station',
    qty: 1,
    unit: 'ea',
    source: 'Schedule',
    amount: null,
    page: 2,
  }
  rpc.mockResolvedValue({
    data: {
      state: 'held',
      reason: 'unpriced',
      partial: {
        items: [x, { ...x, item: 'Drain', amount: 500 }],
        travel: 20,
        hours: 4,
        building: 500,
      },
    },
    error: null,
  })
  const v = renderWithProviders(<FableReview bid="missing" value={null} />)
  expect(await screen.findByText(/Prices needed/)).toBeTruthy()
  expect(screen.getByText(/Tempering station/)).toBeTruthy()
  expect(screen.queryByText('Compare estimates')).toBeNull()
  v.unmount()
})
it('keeps earlier results readable without inventing marks or starting another estimate', async () => {
  invoke.mockClear()
  rpc.mockResolvedValue({
    data: {
      state: 'held',
      reason: 'unpriced',
      partial: {
        building: 20,
        travel: 1,
        hours: 2,
        items: [{ item: 'Drain', qty: 1, page: 1, amount: null }],
      },
    },
    error: null,
  })
  const v = renderWithProviders(<FableReview bid="historic" human="https://counttooling.com/app/?t=example" />)
  fireEvent.click(await screen.findByText('Compare in CountTooling'))
  expect(screen.getByText(/no verified drawing marks/)).toBeTruthy()
  expect(screen.getByText('Your takeoff').getAttribute('href')).toBe('https://counttooling.com/app/?t=example')
  expect(invoke).not.toHaveBeenCalled()
  v.unmount()
})
it.each([
  [1, 1, true],
  [1, undefined, false],
  [undefined, 1, false],
  [undefined, undefined, false],
] as const)('requires both seal receipts, Astra %s and Fable %s', async (a, f, sealed) => {
  const estimate = { items: [], total: 100, hours: 1, sheets: [], travel: 0, building: 100 }
  rpc.mockResolvedValue({
    data: {
      state: 'done', assisted: true, astra: { ...estimate, inputSeal: a }, fable: { ...estimate, inputSeal: f },
    },
    error: null,
  })
  const v = renderWithProviders(<FableReview bid="paired" value={500} />)
  await screen.findByText('Compare estimates')
  expect(!!screen.queryByText(/Sealed independently/)).toBe(sealed)
  expect(!!screen.queryByText(/Earlier assisted estimate/)).toBe(!a)
  v.unmount()
})
