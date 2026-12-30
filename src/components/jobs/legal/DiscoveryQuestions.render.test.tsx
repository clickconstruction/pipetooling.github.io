// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DiscoveryQuestions, type DiscoveryQuestion } from './DiscoveryQuestions'
import { legalRpc, legalRpcData } from '../../../lib/legal/legalRpc'

import { findQuestionSources, openQuestionSource } from '../../../lib/legal/discoverySources'

vi.mock('../../../lib/legal/discoverySources', async original => ({
  ...await original<typeof import('../../../lib/legal/discoverySources')>(),
  findQuestionSources: vi.fn(), openQuestionSource: vi.fn(),
}))
vi.mock('../../../lib/legal/legalRpc', () => ({ legalRpc: vi.fn(), legalRpcData: vi.fn() }))
afterEach(() => { cleanup(); vi.resetAllMocks() })
const q: DiscoveryQuestion = {
  id: 'a', matter_id: 'one', payer_name: 'Example', body: 'Where is the ticket?', notes: 'Check the job folder.',
  origin: 'ai', owner_id: null, owner_name: null, author_name: 'Office user', created_at: '2026-12-10T12:00:00Z',
  revision: 1, response: null, responded_at: null, responder_name: null, active: true,
}
const list = (...items: DiscoveryQuestion[]) => ({ data: { items }, error: null })
const owners = [{ id: 'lead', name: 'Team lead' }]
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

it('distinguishes AI questions from office entries even with identical wording cues', async () => {
  vi.mocked(legalRpcData).mockResolvedValue(list(q, { ...q, id: 'b', origin: 'office', body: 'AI follow-up?' }))
  render(<DiscoveryQuestions owners={owners} matterId="one" canAsk />)
  expect((await screen.findByLabelText('AI-generated question')).textContent).toBe('AI')
  expect(legalRpcData).toHaveBeenCalledWith('legal_discovery_questions', { p_matter_id: 'one', p_answered: false })
  click('AI')
  expect(screen.queryByText('AI follow-up?')).toBeNull()
  click('Office')
  expect(screen.queryByLabelText('AI-generated question')).toBeNull()
  click('+ Ask a question')
  fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'What changed?' } })
  vi.mocked(legalRpc).mockResolvedValue(null)
  click('Add question')
  await waitFor(() => expect(legalRpc).toHaveBeenCalledWith('legal_discovery_update', expect.objectContaining({ p_matter_id:'one', p_action:'ask', p_text:'What changed?' })))
})

it('reuses the same question across accounts, assignment and answered history', async () => {
  const owned = { ...q, owner_name: 'Team lead', owner_id: 'lead', revision: 2 }
  vi.mocked(legalRpcData).mockResolvedValueOnce(list(q)).mockResolvedValueOnce(list(owned)).mockResolvedValueOnce(list())
    .mockResolvedValueOnce(list({ ...owned, responded_at: q.created_at, response: 'See ticket 11.', responder_name: 'Team lead' }))
  vi.mocked(legalRpc).mockResolvedValue(null)
  render(<DiscoveryQuestions owners={owners} />)
  fireEvent.click(await screen.findByText(/Where is the ticket/))
  fireEvent.change(screen.getByLabelText(/Owner/), { target: { value:'lead' } })
  expect(await screen.findByText('Example · Team lead')).toBeTruthy()
  fireEvent.click(screen.getByText(/Where is the ticket/))
  fireEvent.change(screen.getByLabelText(/Your answer/), { target: { value:'See ticket 11.' } })
  click('Save answer and close')
  await screen.findByText('No open questions.')
  expect(legalRpc).toHaveBeenLastCalledWith('legal_discovery_update', expect.objectContaining({ p_id:'a', p_revision:2, p_action:'answer', p_text:'See ticket 11.' }))
  click('Answered')
  fireEvent.click(await screen.findByText(/Where is the ticket/))
  expect(screen.getByText('See ticket 11.')).toBeTruthy()
  expect(screen.getByText('No sources linked to this answer.')).toBeTruthy()
  expect(screen.getByLabelText('AI-generated question')).toBeTruthy()
  expect(screen.queryByLabelText(/Your answer/)).toBeNull()
})

it('fails visibly without presenting an access error as an empty list', async () => {
  vi.mocked(legalRpcData).mockResolvedValue({ data: null, error: 'Access denied' })
  render(<DiscoveryQuestions owners={owners} />)
  expect((await screen.findByRole('alert')).textContent).toBe('Access denied')
  expect(screen.queryByText('No open questions.')).toBeNull()
})

it('offers a way to start and to return from an empty filter', async () => {
  vi.mocked(legalRpcData).mockResolvedValue(list())
  render(<DiscoveryQuestions owners={owners} matterId="one" canAsk />)
  await screen.findByText('No open questions.')
  click('Ask the first question')
  expect(screen.getByLabelText('Question')).toBeTruthy()
  click('Close form')
  click('AI')
  click('Show all open questions')
  expect(screen.getByRole('button', { name: 'Open' }).getAttribute('aria-pressed')).toBe('true')
})

const file = { kind:'archive' as const, id:'mail', title:'Delivery', filename:'Ticket.pdf', part_id:'file-2', digest:'original' }
const doc = { kind:'document' as const, id:'doc', title:'Minutes' }

it('previews and saves specific parts and documents in one new question without copying labels', async () => {
  vi.mocked(legalRpcData).mockResolvedValue(list())
  vi.mocked(legalRpc).mockResolvedValue(null)
  vi.mocked(findQuestionSources).mockResolvedValueOnce({ choices:[file], more:false }).mockResolvedValueOnce({ choices:[doc], more:false })
  vi.mocked(openQuestionSource).mockResolvedValue({text:'Archived message'})
  render(<DiscoveryQuestions owners={owners} matterId="one" canAsk />)
  await screen.findByText('No open questions.')
  click('+ Ask a question')
  fireEvent.change(screen.getByLabelText('Question'), {target:{value:'Was it delivered?'}})
  click('Cite sources')
  await screen.findByText('Ticket.pdf')
  click('Preview')
  await screen.findByText('Archived message')
  expect(openQuestionSource).toHaveBeenCalledWith('one',file)
  fireEvent.click(screen.getByRole('checkbox'))
  click('Evidence')
  await screen.findByText('Minutes')
  fireEvent.click(screen.getByRole('checkbox'))
  click('Add question')
  await screen.findByText('Question added.')
  expect(legalRpc).toHaveBeenCalledWith('legal_discovery_cite',{
    p_id:null,p_revision:null,p_matter_id:'one',p_text:'Was it delivered?',
    p_sources:[{ kind:'archive',id:'mail',part_id:'file-2' },{ kind:'document',id:'doc' }],
  })
})

it('appends only new sources on the right revision and retains them with the answer', async () => {
  const prior = { ...q, sources:[file] }
  const saved = { ...q, revision:2, sources:[file,doc,{kind:'restricted' as const}] }
  vi.mocked(legalRpcData).mockResolvedValueOnce(list(prior)).mockResolvedValueOnce(list(saved))
    .mockResolvedValueOnce(list({...saved, responded_at:q.created_at, response:'Ticket found'}))
  vi.mocked(legalRpc).mockResolvedValue(null)
  vi.mocked(findQuestionSources).mockResolvedValue({ choices:[file,doc], more:false })
  vi.mocked(openQuestionSource).mockRejectedValue(new Error('Denied'))
  render(<DiscoveryQuestions owners={owners} />)
  fireEvent.click(await screen.findByText(/Where is the ticket/))
  click('Cite question sources')
  await screen.findByText('Cited')
  expect(screen.getByRole<HTMLInputElement>('checkbox',{name:/Ticket/}).disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox',{name:/Minutes/}))
  click('Add 1 citation')
  await screen.findByText('Sources added.')
  expect(legalRpc).toHaveBeenCalledWith('legal_discovery_cite',{
    p_id:q.id,p_revision:1,p_matter_id:'one',p_text:null,p_sources:[{kind:'document',id:'doc'}],
  })
  await screen.findByText(/3 question sources/)
  click('Answered')
  fireEvent.click(await screen.findByText(/Where is the ticket/))
  expect(screen.queryByText('Cite question sources')).toBeNull()
  expect(screen.getByText('Restricted or unavailable source')).toBeTruthy()
  fireEvent.click(screen.getByText('Ticket.pdf'))
  expect((await screen.findByRole('alert')).textContent).toMatch(/Source unavailable/)
})

it('lets the respondent reuse a question attachment and cite new evidence with the answer', async () => {
  const original = { ...q, sources:[file,{kind:'restricted' as const}] }
  vi.mocked(legalRpcData).mockResolvedValueOnce(list(original)).mockResolvedValueOnce(list())
    .mockResolvedValueOnce(list({ ...original, response:'Signed on delivery.', responder_name:'Team lead',
      responded_at:q.created_at, answer_sources:[file,doc] }))
  vi.mocked(legalRpc).mockResolvedValue(null)
  vi.mocked(findQuestionSources).mockResolvedValue({choices:[doc],more:false})
  render(<DiscoveryQuestions owners={owners} />)
  fireEvent.click(await screen.findByText(/Where is the ticket/))
  click('Cite answer sources')
  expect(screen.getByRole('button',{name:'From question'}).getAttribute('aria-pressed')).toBe('true')
  expect(findQuestionSources).not.toHaveBeenCalled()
  const box = screen.getByRole<HTMLInputElement>('checkbox',{name:/Ticket/})
  expect(box.checked).toBe(false)
  fireEvent.click(box)
  click('Evidence')
  fireEvent.click(await screen.findByRole('checkbox',{name:/Minutes/}))
  fireEvent.change(screen.getByLabelText('Your answer'),{target:{value:'Signed on delivery.'}})
  click('Save answer and close')
  await screen.findByText('Answer saved. Find it in Answered.')
  expect(legalRpc).toHaveBeenCalledTimes(1)
  expect(legalRpc).toHaveBeenCalledWith('legal_discovery_answer',{
    p_id:q.id,p_matter_id:'one',p_revision:1,p_text:'Signed on delivery.',
    p_sources:[{kind:'archive',id:'mail',part_id:'file-2'},{kind:'document',id:'doc'}],
  })
  click('Answered')
  await screen.findByText(/2 question sources · 2 answer sources/)
  fireEvent.click(screen.getByText(/Where is the ticket/))
  const question = within(screen.getByRole('region',{name:'Question sources'}))
  const answer = within(screen.getByRole('region',{name:'Answer sources'}))
  expect(question.getByText('Ticket.pdf')).toBeTruthy()
  expect(question.queryByText('Minutes')).toBeNull()
  expect(question.getByText('Restricted or unavailable source')).toBeTruthy()
  expect(answer.getByText('Ticket.pdf')).toBeTruthy()
  expect(answer.getByText('Minutes')).toBeTruthy()
  expect(screen.queryByText('Cite answer sources')).toBeNull()
})

it('keeps the draft after a rejected citation and never silently saves a text-only answer', async () => {
  vi.mocked(legalRpcData).mockResolvedValue(list(q))
  vi.mocked(legalRpc).mockResolvedValue('Source unavailable')
  vi.mocked(findQuestionSources).mockResolvedValue({choices:[file],more:false})
  render(<DiscoveryQuestions owners={owners} matterId="one" />)
  fireEvent.click(await screen.findByText(/Where is the ticket/))
  click('Cite answer sources')
  expect(screen.queryByText('From question')).toBeNull()
  fireEvent.click(await screen.findByRole('checkbox',{name:/Ticket/}))
  fireEvent.change(screen.getByLabelText('Your answer'),{target:{value:'Read it.'}})
  click('Save answer and close')
  await screen.findByText('Source unavailable')
  expect(screen.getByLabelText<HTMLTextAreaElement>('Your answer').value).toBe('Read it.')
  expect(screen.getByText('Answer sources · 1')).toBeTruthy()
  expect(legalRpc).toHaveBeenCalledTimes(1)
  expect(legalRpc).toHaveBeenCalledWith('legal_discovery_answer',expect.objectContaining({p_id:q.id}))
  click('Remove Ticket.pdf')
  expect(screen.queryByText('Answer sources · 1')).toBeNull()
})

it('keeps pending question additions separate from the answer until saved or removed', async () => {
  vi.mocked(legalRpcData).mockResolvedValue(list({...q,sources:[doc]}))
  vi.mocked(findQuestionSources).mockResolvedValue({choices:[file],more:false})
  render(<DiscoveryQuestions owners={owners} matterId="one" />)
  fireEvent.click(await screen.findByText(/Where is the ticket/))
  fireEvent.change(screen.getByLabelText('Your answer'),{target:{value:'Review.'}})
  click('Cite question sources')
  fireEvent.click(await screen.findByRole('checkbox',{name:/Ticket/}))
  click('Cite answer sources')
  fireEvent.click(screen.getByRole('checkbox',{name:/Minutes/}))
  const save = screen.getByRole<HTMLButtonElement>('button',{name:'Save answer and close'})
  expect(save.disabled).toBe(true)
  click('Remove Ticket.pdf')
  expect(save.disabled).toBe(false)
  expect(screen.getByText('Answer sources · 1')).toBeTruthy()
  expect(legalRpc).not.toHaveBeenCalled()
})
