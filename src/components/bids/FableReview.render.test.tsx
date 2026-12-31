// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { FableReview } from './FableReview'
const { rpc, invoke } = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { rpc, functions: { invoke } } }))
it('asks before a paid request and sends only identifiers to the estimator', async () => {
  rpc.mockResolvedValue({ data: { state: 'available', event: 'event-one' }, error: null })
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
  rpc.mockResolvedValue({ data: { state: 'running', automatic: true, astraState: 'waiting' }, error: null })
  const v = renderWithProviders(<FableReview bid="auto" value={null} />)
  expect(await screen.findByText(/started automatically · Extra High/)).toBeTruthy()
  expect(screen.queryByText('Ask Fable too')).toBeNull()
  v.unmount()
})
