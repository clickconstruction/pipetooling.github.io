// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { Bid } from '../../types/bids'
import { RobotStatusSheet } from './RobotStatusSheet'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))

const bid = { id: 'b1', project_name: 'ZZ Test Dental', bid_number: '543', robot_way: 'beside',
  bid_date_sent: null, plans_link: 'plans', service_type_id: 's1' } as unknown as Bid

function show(b: Bid) {
  renderWithProviders(<RobotStatusSheet input={{ bid: b, serviceTypeName: 'Plumbing', run: null,
    openQuestions: 0, presence: null, twinBidNumber: null }} twin={null}
    onClose={vi.fn()} onOpenRobotBoard={vi.fn()} onCompare={vi.fn()} onToggleRequest={vi.fn()} onOpenQuestions={vi.fn()} />)
}

it('leaves regular bids on the existing robot controls without a pilot call', async () => {
  rpc.mockClear()
  show({ ...bid, project_name: 'Dental' })
  await settle()
  expect(rpc).not.toHaveBeenCalled()
  expect(screen.queryByText('Ask Astra to count')).toBeNull()
})

it('requests work, answers the displayed event and approves only the returned draft', async () => {
  rpc.mockReset()
  for (const data of [
    { state: 'ready', event: null },
    { state: 'queued', event: '1' },
    { state: 'waiting', event: '1', result: { kind: 'question', question: 'Include P1?' } },
    null,
    { state: 'review', event: '2', result: { kind: 'draft', lines: [{ name: 'Lav', count: 2, page: 1, source: 'P1' }] } },
    { state: 'approved', event: '2' },
  ]) rpc.mockResolvedValueOnce({ data: data && { ...data, enabled: true }, error: null })
  show(bid)
  fireEvent.click(await screen.findByText('Ask Astra to count'))
  await screen.findByText('In line for the next free turn.')
  fireEvent.click(screen.getByText('Refresh'))
  const field = await screen.findByLabelText('Include P1?')
  expect((screen.getByText('Answer and resume') as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(field, { target: { value: 'Yes' } })
  fireEvent.click(screen.getByText('Answer and resume'))
  await screen.findByText('PDF page 1 · P1')
  expect(screen.getByText(/Needs a rate/)).toBeTruthy()
  expect(rpc).toHaveBeenCalledWith('astra_bid', { p_action: 'answer', p_answer: 'Yes', p_event: '1', p_bid: 'b1' })
  fireEvent.click(screen.getByText('Approve internal draft'))
  await waitFor(() => expect(screen.getByText(/You approved/)).toBeTruthy())
  expect(rpc).toHaveBeenLastCalledWith('astra_bid', { p_action: 'approve', p_bid: 'b1', p_event: '2', p_answer: null })
})

it('keeps another estimator’s request status-only for the operator', async () => {
  rpc.mockReset()
  const { AstraSurfaceContext } = await import('./AstraSurface')
  const status = { state: 'waiting', mine: false, id: bid.id, step: null, position: null, answered: false, queuedAt: null, updated: null } as const
  renderWithProviders(
    <AstraSurfaceContext.Provider value={{
      row: () => status, open: vi.fn(), board: null, console: null, summary: null,
      line: () => ({group: 'left', head: 'Astra · Waiting on estimator', line: 'Assigned estimator only', tone: 'amber', bar: null, press: null}),
    }}>
      <RobotStatusSheet input={{bid,serviceTypeName:'Plumbing',run:null,openQuestions:0,presence:null,twinBidNumber:null}}
        twin={null} onClose={vi.fn()} onOpenRobotBoard={vi.fn()} onCompare={vi.fn()}
        onToggleRequest={vi.fn()} onOpenQuestions={vi.fn()} />
    </AstraSurfaceContext.Provider>
  )
  await screen.findByText('Assigned estimator only')
  expect(screen.queryByText('Answer and resume')).toBeNull()
  expect(rpc).not.toHaveBeenCalled()
})
