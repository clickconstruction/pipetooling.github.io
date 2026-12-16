// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { Bid } from '../../types/bids'
import { astraLine, type AstraFleet, type AstraRow } from '../../lib/bids/astraFleet'
import { AstraSurfaceContext } from './AstraSurface'
import { RobotStatusSheet } from './RobotStatusSheet'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))

const updated = '2026-12-14T23:00:12.123456+00:00'
const show = 'Show estimate for 5 seconds'
const start = 'Bid alongside Astra'
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const visible = () => document.body.textContent?.includes('$23,456.78')
const shown = { state: 'shown', total: 23456.78 }
afterEach(() => { vi.useRealTimers(); rpc.mockReset() })

function scenario({ owner = null, beside = false, priced = true, training = false, ops = true,
  waiting = false, flash = () => shown }: {
    owner?: string | null; beside?: boolean; priced?: boolean; training?: boolean; ops?: boolean
    waiting?: boolean; flash?: () => unknown
  } = {}) {
  const open = vi.fn()
  const reload = vi.fn()
  const refresh = vi.fn()
  const mine = owner === 'self'
  const state = waiting ? 'waiting' : 'review'
  rpc.mockImplementation(async (name, args) => {
    if (name === 'astra_bid') return { data: { state, event: 'event1', enabled: beside, training,
      visibility: beside ? 'beside' : 'end',
      result: waiting && beside ? {kind:'question', question:'Include the alternate?'} :
        priced && beside ? { kind:'draft', lines:[], estimate: { total:23456.78, building:23450, travel:6.78,
          hours:5,crew:2,miles:3,travelRate:1.13,days:1,items:[],sheets:[],basis:'Private basis',
          exclusions:'',assumptions:'',uncertainty:'',noExtras:'' } } : null } }
    if (name !== 'astra_alongside') throw Error('Unexpected call')
    if (args.p_action === 'options') return { data: training ? { state: 'training' }
      : {state:'available', claim: !mine, flash: priced && !waiting, beside} }
    return { data: args.p_action.endsWith('flash') ? await flash() : { state:'joined' } }
  })
  function Sheet() {
    const [id, select] = useState('source7')
    const [robot, change] = useState('shadow5')
    const [stamp, update] = useState(updated)
    const navigate = useNavigate()
    const bid = { id, estimator_id: owner, bid_number: '72', project_name: 'Synthetic Offices',
      robot_way: beside ? 'beside' : 'blind', bid_value: 90001 } as Bid
    const row: AstraRow = { id, mine, updated:stamp, automatic:true, hidden:!beside, priced,
      state, step:null, position:null, queuedAt:null, answered:false }
    return <AstraSurfaceContext.Provider value={{ viewer:{ id:'self', ops }, identity:'self', row:()=>row,
      line:()=>astraLine({asOf:updated, checker:'enabled'} as AstraFleet,row), refresh, open:vi.fn(), board:null,console:null,summary:null }}>
      {id && <RobotStatusSheet input={{bid,serviceTypeName:'Plumbing',run:null,openQuestions:0,presence:null,twinBidNumber:null}}
        twin={{id:robot} as Bid} onClose={()=>select('')} onOpenCheck={open} onReloadBids={reload}
        onOpenRobotBoard={vi.fn()} onCompare={vi.fn()} onToggleRequest={vi.fn()} onOpenQuestions={vi.fn()} />}
      <button onClick={()=>select('another')}>Switch bid</button>
      <button onClick={()=>change('shadow9')}>Switch robot</button>
      <button onClick={()=>update('new')}>New update</button>
      <button onClick={()=>navigate('/elsewhere')}>Navigate</button>
    </AstraSurfaceContext.Provider>
  }
  renderWithProviders(<Sheet />)
  return { open, reload, refresh }
}

it('opens the exact status-only finished pickup only after explicit self-assignment', async () => {
  const { open, reload } = scenario()
  await screen.findByText(start)
  expect(screen.getByText('Astra · Status only')).toBeTruthy()
  expect(screen.getByText('Astra · Bid ready · hidden')).toBeTruthy()
  expect(screen.getByRole('list',{ name:'Astra progress' }).children).toHaveLength(5)
  click(start)
  expect(screen.getByText(/counts as assisted/)).toBeTruthy()
  click('Cancel')
  expect(rpc).toHaveBeenCalledTimes(1)
  click(start)
  click('Assign to me and open Counts')
  await waitFor(()=>expect(open).toHaveBeenCalledOnce())
  expect(open).toHaveBeenCalledWith(expect.objectContaining({id:'source7', estimator_id:'self', robot_way:'beside',bid_value:90001}))
  expect(reload).toHaveBeenCalledOnce()
  expect(rpc.mock.calls.map(c=>c[1].p_action)).toEqual(['options','claim_join'])
  expect(rpc).toHaveBeenLastCalledWith('astra_alongside', {p_action:'claim_join',p_bid:'source7',p_viewer:'self',p_updated:updated,p_event:null})
})

it('does not offer to take someone else’s bid, even for an operator', () => {
  scenario({owner:'other'})
  expect(screen.getByText(/Ask them to review/)).toBeTruthy()
  expect(screen.queryByText(start)).toBeNull()
  expect(screen.queryByText(show)).toBeNull()
  expect(rpc).not.toHaveBeenCalled()
})
it('leaves restricted viewers a next step without asking for a draft', () => {
  scenario({ops:false})
  expect(screen.getByText(/bid lead/)).toBeTruthy()
  expect(rpc).not.toHaveBeenCalled()
})
it.each([null,'self'])('keeps independent practice blind for %s', async owner => {
  scenario({owner,training:true})
  await screen.findByText(/Independent practice/)
  expect(screen.queryByText(start)).toBeNull()
  expect(screen.queryByText(show)).toBeNull()
})
it('explains missing totals and still opens Counts for the owner', async () => {
  const { open } = scenario({owner:'self',priced:false})
  await screen.findByText(/no current dollar total/)
  expect(screen.queryByText(show)).toBeNull()
  click(start)
  click('Open Counts with Astra')
  await waitFor(()=>expect(open).toHaveBeenCalledOnce())
  expect(rpc.mock.calls.map(c=>c[1].p_action)).toEqual(['status','options','join'])
  expect(rpc.mock.calls[2]?.[1].p_event).toBe('event1')
})
it('resumes saved work without a new request, answer, visibility write or approval', async () => {
  const { open } = scenario({owner:'self',beside:true})
  await screen.findByText('Resume in Counts')
  click('Resume in Counts')
  await waitFor(()=>expect(open).toHaveBeenCalledOnce())
  expect(rpc.mock.calls.map(c=>c[1].p_action)).toEqual(['status','options','resume'])
})
it('keeps a returning estimator’s total off by default, including after a refresh, and preserves comparison edits', async () => {
  scenario({owner:'self',beside:true})
  await screen.findByText(show)
  expect(visible()).toBe(false)
  expect(screen.queryByText('Approve internal draft')).toBeNull()
  click(show)
  click('Show for 5 seconds')
  await screen.findByText('Unverified Astra estimate')
  expect(screen.queryByLabelText('Astra bid comparison')).toBeNull()
  click('Hide now')
  click('Refresh')
  await screen.findByText(show)
  expect(visible()).toBe(false)
  click('Open full comparison')
  expect(visible()).toBe(true)
  expect(screen.getByText('Approve internal draft')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Compare with your total'), {target:{value:'12100'}})
  click('Hide full comparison')
  expect(visible()).toBe(false)
  click('Open full comparison')
  expect((screen.getByLabelText('Compare with your total') as HTMLInputElement).value).toBe('12100')
  act(()=>{window.dispatchEvent(new Event('blur'))})
  expect(visible()).toBe(false)
})
it('focuses a waiting question and preserves the unsent reply', async () => {
  const { open } = scenario({owner:'self',beside:true,waiting:true})
  await screen.findByText('Return to question')
  const reply = screen.getByRole('textbox') as HTMLTextAreaElement
  fireEvent.change(reply,{target:{value:'Keep my note'}})
  click('Return to question')
  await waitFor(()=>expect(document.activeElement).toBe(reply))
  expect(reply.value).toBe('Keep my note')
  expect(open).not.toHaveBeenCalled()
})
it('confirms assignment and shows only the unverified total for five seconds', async () => {
  const {open,reload} = scenario()
  await screen.findByText(show)
  vi.useFakeTimers()
  click(show)
  expect(visible()).toBe(false)
  expect(screen.getByText(/counts as assisted/)).toBeTruthy()
  await act(async()=>{ click('Assign to me and show for 5 seconds') })
  expect(visible()).toBe(true)
  expect(screen.getByText('Unverified Astra estimate')).toBeTruthy()
  expect(rpc.mock.calls.map(c=>c[1].p_action)).toEqual(['options','claim_flash'])
  act(()=>{ vi.advanceTimersByTime(4999) })
  expect(visible()).toBe(true)
  act(()=>{ vi.advanceTimersByTime(1) })
  expect(visible()).toBe(false)
  expect(open).not.toHaveBeenCalled()
  expect(reload).toHaveBeenCalledOnce()
})
it.each(['Hide now','Close','Switch bid','Switch robot','New update','Navigate','blur','pagehide','visibilitychange'])(
  'clears the amount on %s', async when=>{
    scenario({owner:'self'})
    await screen.findByText(show)
    click(show)
    click('Show for 5 seconds')
    await screen.findByText('Unverified Astra estimate')
    expect(visible()).toBe(true)
    await act(async()=>{
      if(when==='visibilitychange') document.dispatchEvent(new Event(when))
      else if(when==='blur'||when==='pagehide') window.dispatchEvent(new Event(when))
      else click(when)
    })
    expect(visible()).toBe(false)
  })
it.each(['blur','Switch robot','Close','Navigate'])('discards a response after %s', async when=>{
  let finish!: (result: unknown)=>void
  const answer = new Promise(resolve=>{ finish=resolve })
  scenario({owner:'self',flash:()=>answer})
  await screen.findByText(show)
  click(show)
  click('Show for 5 seconds')
  await act(async()=>{
    if (when==='blur') window.dispatchEvent(new Event('blur'))
    else click(when)
  })
  await act(async()=>{finish(shown)})
  expect(visible()).toBe(false)
})
it('discards a delayed reply even when the same bid remains open', async () => {
  let finish!: (result: unknown)=>void
  const reply = new Promise(resolve=>{finish=resolve})
  scenario({owner:'self',flash:()=>reply})
  await screen.findByText(show)
  vi.useFakeTimers()
  click(show)
  click('Show for 5 seconds')
  await act(async()=>{
    vi.advanceTimersByTime(5001)
    finish(shown)
  })
  expect(visible()).toBe(false)
  expect(screen.getByText(/current estimate is unavailable/)).toBeTruthy()
})
it.each([null,0,-1,Infinity,'23456'])('never invents a total from %s',async total=>{
  scenario({owner:'self',flash:()=>({state:'shown',total})})
  await screen.findByText(show)
  click(show)
  click('Show for 5 seconds')
  await screen.findByText(/current estimate is unavailable/)
  expect(document.body.textContent).not.toContain('$')
})
