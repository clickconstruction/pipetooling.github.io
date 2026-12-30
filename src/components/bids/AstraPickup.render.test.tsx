// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { AstraFleet } from '../../lib/bids/astraFleet'
import { AstraPickup } from './AstraPickup'
import { AstraBidPanel } from './AstraBidPanel'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))
const fleet: AstraFleet = {
  asOf: '',
  busy: false,
  checker: 'enabled',
  checkedAt: null,
  blocked: 0,
  queued: 0,
  review: 0,
  recovery: 0,
  rows: [],
  pickup: { enabled: false, version: 'version', ready: 7 },
}
const refresh = vi.fn(async () => {})
it('never offers the switch to an estimator even if a dev response lingers', () => {
  renderWithProviders(
    <AstraPickup role="estimator" fleet={fleet} refresh={refresh} />,
  )
  expect(screen.queryByRole('switch')).toBeNull()
})
it('saves a versioned setting for a dev and reports a concurrent change', async () => {
  rpc.mockResolvedValueOnce({ data: false })
  renderWithProviders(
    <AstraPickup role="dev" fleet={fleet} refresh={refresh} />,
  )
  const toggle = screen.getByRole('switch')
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  fireEvent.click(toggle)
  await waitFor(() => expect(refresh).toHaveBeenCalled())
  expect(rpc).toHaveBeenCalledWith('set_astra_pickup', {
    p_version: 'version',
    p_enabled: true,
  })
  expect(screen.getByRole('alert').textContent).toContain('changed')
})
const props = {
  read: vi.fn(async () => {}),
  bidId: 'bid',
  problem: '',
  busy: false,
}
it('the slider can be left alone, dragged or tapped without requesting a turn', () => {
  renderWithProviders(
    <AstraBidPanel
      {...props}
      view={{
        state: 'ready',
        enabled: false,
        visibility: 'later',
        event: null,
      }}
    />,
  )
  const slider = screen.getByRole('slider')
  expect(screen.queryByText('Ask Astra to bid')).toBeNull()
  expect(props.read).not.toHaveBeenCalled()
  fireEvent.pointerDown(slider)
  fireEvent.change(slider, { target: { value: 0 } })
  fireEvent.change(slider, { target: { value: 2 } })
  fireEvent.pointerUp(slider)
  expect(props.read).toHaveBeenCalledTimes(1)
  expect(props.read).toHaveBeenCalledWith('visibility', null, 'end')
  fireEvent.click(screen.getByText('Bid beside me'))
  expect(props.read).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Keep hidden'))
  expect(props.read).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Bid beside me'))
  fireEvent.click(screen.getByText('Switch to assisted'))
  expect(props.read).toHaveBeenLastCalledWith('visibility', null, 'beside')
})
it('does not offer early review or an approval for a training bid', () => {
  renderWithProviders(
    <AstraBidPanel
      {...props}
      view={{
        state: 'review',
        enabled: false,
        visibility: 'end',
        training: true,
        event: 'run',
      }}
    />,
  )
  expect(screen.queryByRole('slider')).toBeNull()
  expect(screen.queryByText('Approve internal draft')).toBeNull()
  expect(screen.getByText(/Independent practice/)).toBeTruthy()
})
it('sent comparisons cannot change counts or resume a question', () => {
  renderWithProviders(
    <AstraBidPanel
      {...props}
      view={{
        state: 'review',
        enabled: false,
        closed: true,
        event: 'run',
        result: { kind: 'question', question: 'Alternate A?' },
      }}
    />,
  )
  expect(screen.getByText('Alternate A?')).toBeTruthy()
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByText('Approve internal draft')).toBeNull()
})
