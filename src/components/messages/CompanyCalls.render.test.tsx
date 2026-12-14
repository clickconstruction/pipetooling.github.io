// @vitest-environment jsdom
import { beforeEach, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { CompanyCalls, FindCaller } from './CompanyCalls'
import { PhoneAttention, FieldCallback, SuggestedCall } from './PhoneAttention'
const io = vi.hoisted(() => ({ fetchCalls: vi.fn(), fetchAttention: vi.fn(), lookupCaller: vi.fn(), fieldCallback: vi.fn(), done: vi.fn(), add: vi.fn() }))
vi.mock('../../lib/quo/phoneReviewIo', () => io)
vi.mock('../../lib/calls/callTasksIo', () => ({ supabaseCallTasksIo: () => io }))
const record = {
  id: 'm1',
  contact_id: 'c1',
  name: 'Dana',
  at: '2026-11-16T18:00:00Z',
  seconds: 75,
  mailbox: 'team',
  direction: 'out',
  channel: 'call',
  handler: 'Office',
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
beforeEach(() => vi.resetAllMocks())
it('makes no admin read for a dispatcher', () => {
  renderWithProviders(<CompanyCalls userId="1" role="assistant" openThread={vi.fn()} />)
  expect(screen.queryByText('Call log')).toBeNull()
  expect(io.fetchCalls).not.toHaveBeenCalled()
})
it('searches, opens the matching line and removes the dialog', async () => {
  const jump = vi.fn()
  io.fetchCalls.mockResolvedValueOnce([]).mockResolvedValueOnce([record])
  renderWithProviders(<CompanyCalls userId="1" role="master_technician" openThread={jump} />)
  press('Call log')
  await screen.findByText(/Nothing matched/)
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '555-0118' } })
  fireEvent.change(screen.getByLabelText('Direction'), { target: { value: 'out' } })
  press('Search')
  await screen.findByText('Dana')
  expect(io.fetchCalls).toHaveBeenLastCalledWith(expect.objectContaining({ direction: 'out', q: '555-0118' }), undefined)
  fireEvent.click(screen.getByText('Dana'))
  expect(jump).toHaveBeenCalledWith('c1', 'm1')
  expect(screen.queryByRole('dialog')).toBeNull()
})
it('uses the last displayed call as the cursor without skipping the extra row', async () => {
  const rows = Array.from({ length: 51 }, (_, i) => ({ ...record, id: String(i), name: 'Caller ' + i }))
  io.fetchCalls.mockResolvedValueOnce(rows).mockResolvedValueOnce(rows.slice(50))
  renderWithProviders(<CompanyCalls userId="1" role="dev" openThread={vi.fn()} />)
  press('Call log')
  fireEvent.click(await screen.findByText('Older calls'))
  await screen.findByText('Caller 50')
  expect(io.fetchCalls).toHaveBeenLastCalledWith(expect.anything(), rows[49])
  expect(screen.queryByText('Older calls')).toBeNull()
})
it('does not choose among shared numbers', async () => {
  io.lookupCaller.mockResolvedValue([
    { name: 'Pat', id: 'a' },
    { name: 'Sam', id: 'b' },
  ])
  const jump = vi.fn()
  renderWithProviders(<FindCaller openThread={jump} />)
  press('Find caller')
  fireEvent.change(screen.getByLabelText('Caller’s number'), { target: { value: '5125550123' } })
  press('Find')
  await screen.findByText(/Several people/)
  expect(jump).not.toHaveBeenCalled()
})
it('presents a failed delivery and settles only the selected task', async () => {
  const tasks = ['visit', 'bill', 'estimate'].map((id) => ({ id, name: 'Dana', what: id, contact_id: 'c1' }))
  io.fetchAttention.mockResolvedValue({ tasks, failed: [record] })
  io.done.mockResolvedValue(undefined)
  renderWithProviders(<PhoneAttention contactId="c1" />)
  await screen.findByText(/Text failed/)
  fireEvent.click(screen.getAllByText('Review this call task')[0]!)
  fireEvent.click(screen.getAllByText('I called · Close this task')[0]!)
  await waitFor(() => expect(io.done).toHaveBeenCalledWith('visit', 'called', null))
  expect(io.done).toHaveBeenCalledTimes(1)
})
it('waits for the office request to be accepted before reporting success', async () => {
  io.fieldCallback.mockResolvedValueOnce('ready').mockRejectedValueOnce(new Error('offline')).mockResolvedValue('pending')
  renderWithProviders(<FieldCallback jobId="j" />)
  await waitFor(() => expect(io.fieldCallback).toHaveBeenCalledWith('j', false))
  press('Ask office to call')
  await waitFor(() => expect(io.fieldCallback).toHaveBeenCalledTimes(3))
  expect(io.fieldCallback).toHaveBeenCalledWith('j', true)
  await screen.findByText('Office callback pending')
})

const line = {id:'line-1',contactId:'c1',contact:{kind:'customer',name:'Dana'},channel:'call',direction:'in',at:record.at,who:'Dana',body:'',tied:true,transcript:'Dana: Please call me back.'} as const
it('keeps the suggested call editable, scoped and opt-in',async()=>{
  io.add.mockResolvedValue('task1')
  renderWithProviders(<SuggestedCall jobId="job1" line={line}/>)
  fireEvent.click(screen.getByText(/Suggested follow-up/))
  expect(io.add).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Call task'),{target:{value:'Confirm the access time'}})
  press('Add call task')
  await screen.findByText('Call task added.')
  expect(io.add).toHaveBeenCalledWith(expect.objectContaining({what:'Confirm the access time',contactId:'c1',jobKey:'pipeline:job1',stepKey:'review:line-1'}))
})
it('dismisses without writing and excludes untied conversations',()=>{
  renderWithProviders(<><SuggestedCall jobId="job1" line={line}/><SuggestedCall jobId="job2" line={{...line,tied:false}}/></>)
  fireEvent.click(screen.getByText(/Suggested follow-up/))
  press('Dismiss')
  expect(screen.queryByText(/Suggested follow-up/)).toBeNull()
  expect(io.add).not.toHaveBeenCalled()
})
