// @vitest-environment jsdom
import { expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, screen, render, within } from '@testing-library/react'
import { ReviewWorksheet } from './ReviewWorksheet'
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

const waiting = {
  visibility: 'beside', event: 'turn', state: 'waiting', enabled: true,
  result: { kind: 'question', question: 'Include the second floor?' },
  checkpoint: {
    ...result, planDigest: 'abc',
    lines: [{ ...result.lines[0], rate: 12, amount: 24 }, { ...result.lines[0], name: 'Tub', rate: null, amount: null }],
  },
}

it('retries a paused takeoff once from the same verified counts', async () => {
  const paused = { ...waiting, result: null, state: 'held', step: 'invalid', holdDetail: 'book:2', canResume: true }
  const queued = { ...paused, state: 'queued', event: 'next', canResume: false }
  rpc.mockResolvedValueOnce({data: paused,error:null}).mockResolvedValue({data:queued,error:null})
  render(<BidsRobotTab {...props} />)
  await screen.findByText(/Rejected takeoff row 2 · price book match/)
  const button = screen.getByText('Retry from saved counts')
  fireEvent.click(button)
  fireEvent.click(button)
  await screen.findByText(/In line for the next free turn/)
  expect(screen.queryByText('Retry from saved counts')).toBeNull()
  expect(rpc.mock.calls.filter(([, args]) => args.p_action === 'resume_takeoff')).toEqual([
    ['astra_bid', { p_bid: '1', p_event:'turn', p_action:'resume_takeoff' }],
  ])
})

it('pairs the saved basis with one answer and reads back the server record after leaving', async () => {
  const reply = { event: 'turn', by: 'me', at: '2026-01-02T12:00:00Z', question: waiting.result, answer: 'Base only' }
  let work: object = waiting
  rpc.mockImplementation((name, args) => {
    if (name !== 'astra_bid') return Promise.resolve({ data: null, error: null })
    if (args.p_action === 'answer') work = { ...waiting, event: 'next', state: 'queued', result: null, decisions: [reply] }
    return Promise.resolve({ data: work, error: null })
  })
  const { unmount } = render(<BidsRobotTab {...props} />)
  const field = await screen.findByLabelText('Your answer for Astra')
  expect(screen.getByText(/Priced fixture subtotal/).parentElement?.textContent).toContain('24')
  expect(screen.getByLabelText('Saved work').textContent).toContain('1 of 2 lines priced')
  expect(screen.getAllByText(/PDF page 1/).length).toBeGreaterThan(0)
  fireEvent.change(field, { target: { value: ' Base only ' } })
  const submit = screen.getByText('Answer and resume')
  fireEvent.click(submit)
  fireEvent.click(submit)
  await screen.findByText('Base only')
  expect(rpc.mock.calls.filter(([, args]) => args.p_action === 'answer')).toEqual([
    ['astra_bid', { p_bid: '1', p_action: 'answer', p_event: 'turn', p_answer: 'Base only' }],
  ])
  unmount()
  render(<BidsRobotTab {...props} />)
  await screen.findByText('Base only')
  expect(screen.queryByText('Answer and resume')).toBeNull()
})

it('does not claim success if a different answer won the race', async () => {
  rpc.mockResolvedValue({ data: waiting, error: null })
  render(<BidsRobotTab {...props} />)
  fireEvent.change(await screen.findByLabelText('Your answer for Astra'), { target: { value: 'Office' } })
  fireEvent.click(screen.getByText('Answer and resume'))
  await screen.findByText(/Could not confirm your answer/)
  expect(screen.queryByText(/Your saved answers/)).toBeNull()
})

it.each([{ training: true }, { visibility: 'later' }, { state: 'stale' }, { state: 'reassigned' }])(
  'drops saved work and decisions on a restricted response %j', async patch => {
    rpc.mockResolvedValue({ data: { ...waiting, decisions: [{ answer: 'Do not show' }], ...patch }, error: null })
    render(<BidsRobotTab {...props} />)
    await screen.findByText(/Blind review|bid or its plans changed|estimator changed/)
    expect(screen.queryByText(/Do not show|second floor|Saved fixture counts|Answer and resume/)).toBeNull()
  },
)

it('restores the last decision on return, compares saved work and rejects a stale save', async () => {
  const history: object[] = []
  const now = { state: 'review', revision:'set1', decisions:[], draft:result }
  const at = '2026-12-20T11:00:00Z'
  let visits = 0
  let conflict = false
  rpc.mockImplementation((_,args) => {
    const reply = (data:unknown) => Promise.resolve({data,error:null})
    if(args.p_action === 'status') return reply({state:'review',event:'q',reviewKey:'token',result})
    if(args.p_action === 'review_visit'){
      visits++
      return reply({current:now, seen:visits>1 ? at:null, changed:visits>1,
        previous: visits>1 ? {...now,draft:{...result,lines:[{...result.lines[0],count:4}]}}:null,
        previousAt:visits>1 ? at:null,history:[...history],oldAnswers:[]})
    }
    if(args.p_action === 'review_decide' && !conflict) {
      const entry=JSON.parse(args.p_answer)
      history.unshift({...entry,revision:'set1',at,id:'saved'})
      return reply({saved:'saved',at})
    }
    return reply(null)
  })
  const {unmount} = render(<BidsRobotTab {...props} />)
  await screen.findByText('Your first saved review')
  fireEvent.click(screen.getByText('Already answered'))
  fireEvent.change(screen.getByLabelText('Superseding source'),{target:{value:'Addendum 02'}})
  fireEvent.click(screen.getByText('Save source'))
  await screen.findByText('Saved to your decision history.')
  unmount()
  render(<BidsRobotTab {...props} />)
  await screen.findByText('Since your last visit')
  expect(screen.getAllByText(/Addendum 02/).length).toBeGreaterThan(0)
  expect(screen.getByText(/4 ea/)).toBeTruthy()
  expect(screen.queryByText('Add to RFI')).toBeNull()
  conflict = true
  fireEvent.click(screen.getByText('Reopen question'))
  await screen.findByText(/Another tab or the estimate may have changed/)
  expect(history).toHaveLength(1)
  expect(screen.queryByText('Add to RFI')).toBeNull()
})

it('restores a bookmark, line response and private wording by choice without leaking the reply', async () => {
  const history: object[] = []
  const at='2026-12-22T12:00:00Z'
  rpc.mockImplementation((_,args) => {
    const reply = (data:unknown)=>Promise.resolve({data,error:null})
    if(args.p_action==='status') return reply({state:'review',event:'q',reviewKey:'r',result})
    if(args.p_action==='review_visit') return reply({
      current:{state:'review',revision:'set1',decisions:[],draft:result},seen:null,
      previous:null,changed:false,history:[...history],oldAnswers:[],
    })
    const id='d'+history.length
    history.unshift({...JSON.parse(args.p_answer),revision:'set1',at,id})
    return reply({saved:id,at})
  })
  const first=render(<BidsRobotTab {...props} />)
  fireEvent.click(await screen.findByText('Bookmark this note'))
  await screen.findByText('Remove bookmark')
  fireEvent.change(screen.getByLabelText('Who replied, when and what did you decide?'),{target:{value:'Internal estimate $321'}})
  fireEvent.click(screen.getByText('Save line response'))
  await screen.findByText('Saved')
  fireEvent.click(screen.getByText('Add to supplier draft'))
  fireEvent.click(screen.getByText('Save Supplier wording'))
  await screen.findByText(/Last entry/).then(()=>expect(history).toHaveLength(3))
  first.unmount()
  render(<BidsRobotTab {...props} />)
  await screen.findByText('Go to my bookmarked note')
  expect((screen.getByLabelText('Who replied, when and what did you decide?') as HTMLTextAreaElement).value).toContain('321')
  fireEvent.click(screen.getByText('Supplier'))
  const box=screen.getByLabelText('Supplier draft') as HTMLTextAreaElement
  expect(box.value).toBe('')
  fireEvent.click(screen.getByText('Load saved wording'))
  expect(box.value).toContain('Sink')
  expect(box.value).not.toMatch(/321|Internal|999/)
  expect((screen.getByText('RFI') as HTMLButtonElement).getAttribute('aria-pressed')).toBe('false')
})

it('never opens the history channel for a blind response even with a stray review key',async()=>{
  rpc.mockResolvedValue({data:{...waiting, visibility:'later', reviewKey:'stray'},error:null})
  render(<BidsRobotTab {...props}/>)
  await screen.findByText(/Blind review/)
  expect(rpc.mock.calls).toEqual([['astra_bid',{p_bid:'1',p_action:'status'}]])
})

it('saves individual worksheet choices, opens only the allowed sheet and can undo the selection', async () => {
  const open = vi.fn()
  rpc.mockImplementation((_,args)=>{
    const data=args.p_action==='status' ? {state:'review',event:'q',reviewKey:'v',result}
      :args.p_action==='review_visit'?{current:{revision:'r',state:'review',draft:result,decisions:[]},history:[],oldAnswers:[]}
      :{saved:JSON.parse(args.p_answer).choice,at:'2026-12-20T12:00:00Z'}
    return Promise.resolve({data,error:null})
  })
  render(<BidsRobotTab {...props} worksheets={{allowed:tab=>tab==='takeoffs',open}}/>)
  await screen.findByText('Your first saved review')
  expect(screen.queryByText('Select for Pricing')).toBeNull()
  fireEvent.click(screen.getByText('Select for Takeoffs'))
  fireEvent.click(await screen.findByText(/Compare in Takeoffs/))
  expect(open).toHaveBeenCalledWith('takeoffs',[0],'v')
  fireEvent.click(screen.getByText('Undo selection'))
  await screen.findByText('Select for Takeoffs')
  expect(screen.queryByText(/Compare in Takeoffs/)).toBeNull()
  expect(rpc.mock.calls.map(([,args])=>args.p_action)).toEqual(['status','review_visit','review_decide','review_decide'])
})

it.each([['v','beside',true],['older','beside',false],['v','end',false]])(
  'reads worksheet sources afresh for key %s and mode %s', async(token,visibility,visible)=>{
    rpc.mockResolvedValue({data:{state:'review',event:'e',reviewKey:'v',visibility,result},error:null})
    render(<ReviewWorksheet reference={{bid:'1',owner:'me',tab:'takeoffs',token:String(token),version:null,indices:[0]}} close={vi.fn()}/>)
    if(visible)await screen.findByText(/PDF 1 · P1/)
    else await screen.findByText(/review has changed/)
    expect(!!screen.queryByText(/Sink/)).toBe(visible)
    expect(rpc.mock.calls).toEqual([['astra_bid',{p_bid:'1',p_action:'status'}]])
  },
)

it('follows the saved count ref in Takeoff evidence after pricing reorders and renames fixtures', async () => {
  const first = { ...result.lines[0], links: [{ role: 'description', page: 3, source: 'P6 sink' }] }
  const second = { ...first, name: 'Lav', links: [{ role: 'installation', page: 2, source: 'P5 L1' }] }
  const row = { qty: 2, unit: 'ea', section: 'fixture', page: 1, amount: 1, source: 'P1', method: 'counted', match: 'direct' }
  const estimate = { items: [{ ...row, item: 'Wall lav', ref: 2 }, { ...row, item: 'Kitchen sink', ref: 1 }], sheets: ['P1','P5','P6'],
    travel: 0, total: 2, basis: '', building: 2 }
  rpc.mockResolvedValue({ data: { state: 'review', result: { ...result, planDigest: 'a'.repeat(64), estimate, lines: [first,second] } } })
  render(<BidsRobotTab {...props} />)
  await screen.findByText('Add to call')
  const articles = screen.getAllByRole('article')
  const lav = articles.find(a => a.textContent?.includes('Wall lav'))
  expect(lav?.textContent).toContain('Installation detail · PDF page 2 · P5 L1')
  expect(lav?.textContent).toContain('Description · Not cited')
  expect(articles.find(a => a.textContent?.includes('Kitchen sink'))?.textContent).toContain('Description · PDF page 3 · P6 sink')
})

it('finds flagged counts by cost and keeps the internal cost check out of the discrepancy draft', async () => {
  const issue = { ...result.lines[0], amount: 1, planCheck: { comparison: 'P1 to P2', discrepancy: 'P1 has two, P2 has three.',
    priority: { discrepancy: 'resolve', missing: 'talk', cost: 'cost' }, missing: 'Ask for the drain size.', cost: 'Check carrier labor.' } }
  const clean = { ...issue, name: 'Other fixture', links: [{ role: 'description' }, { role: 'installation' }].map(link =>
    ({ ...link, page: 2, source: 'P2' })), planCheck: { comparison: 'Other fixture matches P2.' } }
  rpc.mockResolvedValue({ data: { state: 'review', result: { ...result, uncertainty: '', planDigest: 'b'.repeat(64), lines: [clean,issue] } } })
  render(<BidsRobotTab {...props} />)
  await screen.findByText('Count discrepancy')
  const evidence = within(screen.getByRole('region', { name: 'Takeoff evidence' }))
  expect(evidence.getByText('Resolve before pricing', { selector: 'strong' })).toBeTruthy()
  fireEvent.click(evidence.getByRole('button', { name: 'Potential additional cost 1' }))
  expect(evidence.queryByText('Other fixture')).toBeNull()
  fireEvent.click(evidence.getByRole('button', { name: 'All priorities' }))
  const search = screen.getByRole('searchbox', { name: 'Find evidence' })
  fireEvent.change(search, { target: { value: 'carrier' } })
  expect(screen.getAllByRole('article').some(a => a.textContent?.includes('Check carrier labor.'))).toBe(true)
  fireEvent.change(search, { target: { value: '' } })
  fireEvent.click(screen.getByLabelText(/Flagged only/))
  expect(screen.getAllByRole('article').some(a => a.textContent?.includes('Other fixture'))).toBe(false)
  fireEvent.click(screen.getByText('Add to RFI'))
  const draft = (screen.getByLabelText('RFI draft') as HTMLTextAreaElement).value
  expect(draft).toContain('P1')
  expect(draft).not.toContain('carrier')
})
