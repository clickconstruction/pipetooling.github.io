// @vitest-environment jsdom
import { expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, screen, render } from '@testing-library/react'
import { BidsRobotTab } from './BidsRobotTab'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))
beforeEach(() => {
  rpc.mockReset()
})
const bid = { id: '1', project_name: 'Test hall', estimator_id: 'me', robot_way: 'beside' } as BidWithBuilder
const props = {
  bid,
  userId: 'me',
  restricted: false,
  trade: 'Plumbing',
  questions: [],
  questionRead: 'read' as const,
  refreshQuestions: vi.fn(),
  status: vi.fn(),
  needs: vi.fn(),
  edit: vi.fn(),
  plans: vi.fn(),
  legacyWork: false,
  statusOpen: false,
}
const result = {
  kind: 'draft',
  uncertainty: 'P1 conflicts with P2',
  lines: [{ name: 'Sink', count: 2, page: 1, source: 'P1', rate: 999 }],
}

it('reads status alone, edits two independent drafts and drops both on a bid switch', async () => {
  rpc.mockResolvedValue({ data: { state: 'review', result }, error: null })
  const { rerender } = render(<BidsRobotTab {...props} />)
  await screen.findByText(/You decide what belongs in the bid/)
  const guidance = screen.getByText('What if I see it differently?')
  fireEvent.click(guidance)
  expect(guidance.closest('details')?.open).toBe(true)
  expect(screen.getByText(/Astra can miss a revision/)).toBeTruthy()
  expect(screen.getByText(/won’t change your counts/)).toBeTruthy()
  fireEvent.click(screen.getByText('Ask who pays'))
  const draft = screen.getByLabelText('RFI draft') as HTMLTextAreaElement
  expect(draft.value).toContain('Which party pays')
  fireEvent.change(draft, { target: { value: 'edited' } })
  fireEvent.click(screen.getByText('Add to supplier draft'))
  expect(draft.value).toContain('Sink · 2 ea')
  expect(draft.value).not.toMatch(/edited|999|conflicts/)
  fireEvent.click(screen.getByText(/RFI •/))
  expect(draft.value).toBe('edited')
  expect(rpc.mock.calls).toEqual([['astra_bid', { p_bid: '1', p_action: 'status' }]])
  rerender(<BidsRobotTab {...props} bid={{ ...bid, id: '2' }} />)
  expect(((await screen.findByLabelText('RFI draft')) as HTMLTextAreaElement).value).toBe('')
})

it('hides blind work and does not request another person’s result', async () => {
  rpc.mockResolvedValue({ data: { state: 'review', visibility: 'end', result }, error: null })
  const { rerender } = render(<BidsRobotTab {...props} questions={['private']} />)
  await screen.findByText(/Blind review/)
  expect(screen.queryByText('What if I see it differently?')).toBeNull()
  expect(screen.queryByText(/private$|P1 conflicts/)).toBeNull()
  expect(screen.queryByLabelText('RFI draft')).toBeNull()
  rerender(<BidsRobotTab {...props} userId="other" />)
  expect(screen.getByText(/Only the assigned/)).toBeTruthy()
  rerender(<BidsRobotTab {...props} restricted />)
  expect(rpc).toHaveBeenCalledTimes(1)
})

it('keeps a short internal brief, removes answered points and separates responses from the drafts', async () => {
  rpc.mockResolvedValue({ data: { state: 'review', result }, error: null })
  render(<BidsRobotTab {...props} questions={['P1 scope?', 'P2 scope?', 'P3 code scope?']} />)
  await screen.findByText('Needs code review')
  for (let i = 0; i < 3; i++) fireEvent.click(screen.getAllByText('Add to call')[0]!)
  expect(screen.getByText('Call brief · 3 of 3')).toBeTruthy()
  expect((screen.getByText('Add to call') as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getAllByLabelText(/Who replied/)[0]!, { target: { value: 'Private response' } })
  fireEvent.click(screen.getAllByText('Already answered')[0]!)
  expect(screen.getByText('Call brief · 2 of 3')).toBeTruthy()
  expect((screen.getByLabelText('RFI draft') as HTMLTextAreaElement).value).toBe('')
  fireEvent.click(screen.getByText('Supplier'))
  expect((screen.getByLabelText('Supplier draft') as HTMLTextAreaElement).value).toBe('')
  fireEvent.click(screen.getByText('Reopen question'))
  expect(screen.getAllByText('Add to call')).toHaveLength(2)
})

it('shows setup for absent work and unknown status on a failed refresh', async () => {
  rpc
    .mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Denied' } })
  render(<BidsRobotTab {...props} />)
  await screen.findByText(/Add the current plans link/)
  fireEvent.click(screen.getByText('Refresh review'))
  expect((await screen.findByRole('alert')).textContent).toContain('Status unknown')
  expect(screen.queryByText(/Check the following/)).toBeNull()
})
