// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { FableReview } from './FableReview'
const { rpc, invoke } = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { rpc, functions: { invoke } } }))

it('Fable comparison, one-click choice, editable quantity and draft have no effect without confirmation', async () => {
  const make = (qty: number, source: string) => ({
    total: qty * 75,
    travel: 0,
    sheets: ['P1', 'P2'],
    days: 1,
    building: qty * 75,
    scheduled: false,
    miles: 0,
    travelRate: 0,
    basis: 'test',
    noExtras: '',
    assumptions: '',
    exclusions: '',
    uncertainty: '',
    sealedAt: '2026-12-30',
    crew: 1,
    hours: 2,
    items: [
      {
        entry: 'Shower head',
        item: 'Test head',
        unit: 'ea',
        qty,
        hours: 2,
        method: 'counted',
        source,
        page: 1,
        rate: 75,
        amount: qty * 75,
        match: 'direct',
        section: 'fixture',
      },
    ],
  })
  const result = {
    state: 'done',
    job: 'test',
    digest: '1234',
    astra: make(2, 'P1 shower'),
    fable: make(4, 'P2 shower\nAdvice (Medium) - Verify the two repeat rooms.'),
    counts: [],
    reviews: [],
  }
  rpc.mockResolvedValue({ data: result, error: null })
  const v = renderWithProviders(<FableReview bid="test" value={800} />)
  fireEvent.click(await screen.findByRole('button', { name: /Shower head/ }))
  expect(screen.getByText(/Fable recommends 4 ea/)).toBeTruthy()
  expect(screen.getByText('Verify the two repeat rooms.')).toBeTruthy()
  expect(screen.getByText(/Comparison suggests/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Fable · 4 ea' }))
  const input = screen.getByRole('spinbutton') as HTMLInputElement
  expect(input.value).toBe('4')
  expect((screen.getByLabelText('Decision note') as HTMLInputElement).value).toContain('Carry 4 ea')
  fireEvent.click(screen.getByRole('button', { name: 'Reconcile the drawings' }))
  expect(input.value).toBe('')
  fireEvent.change(input, { target: { value: '3' } })
  expect(input.value).toBe('3')
  expect(invoke).not.toHaveBeenCalled()
  expect(rpc.mock.calls.map((c) => c[0])).toEqual(['fable_bid'])
  expect(rpc.mock.calls[0][1]).toEqual({ p_bid: 'test' })
  v.unmount()
})
