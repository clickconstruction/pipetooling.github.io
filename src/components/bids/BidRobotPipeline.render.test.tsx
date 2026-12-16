// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { pipelineEntry } from '../../lib/bids/bidPipeline'
import { BidRobotPipeline } from './BidRobotPipeline'
const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))
it('keeps hidden bids anonymous and moves only the selected ticket', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const item = pipelineEntry(
    'b',
    {
      id: 'b',
      mine: true,
      state: 'queued',
      position: 2,
      queueEvent: 'seen',
      answered: false,
      step: null,
      queuedAt: null,
      updated: null,
    },
    null,
    null,
    2,
  )!
  const refresh = vi.fn()
  rpc.mockResolvedValue({ data: { event: 'next', state: 'queued' }, error: null })
  renderWithProviders(
    <BidRobotPipeline
      id="b"
      entries={[item]}
      bids={new Map([['b', { id: 'b', project_name: 'Lake House' } as BidWithBuilder]])}
      fleet={{
        rows: [item.row!],
        queued: 2,
        busy: true,
        checker: 'enabled',
        checkedAt: null,
        asOf: '2026-12-14T00:00:00Z',
        blocked: 0,
        review: 0,
        recovery: 0,
      }}
      close={vi.fn()}
      refresh={refresh}
      details={vi.fn()}
    />,
  )
  expect(screen.getByText(/Some bids are private/)).toBeTruthy()
  expect(screen.getByText(/busy on another bid/)).toBeTruthy()
  fireEvent.click(screen.getByText('Move to front'))
  await waitFor(() => expect(refresh).toHaveBeenCalled())
  expect(rpc).toHaveBeenCalledWith('astra_bid', { p_bid: 'b', p_action: 'front', p_event: 'seen' })
})
