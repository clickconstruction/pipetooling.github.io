// @vitest-environment jsdom
/**
 * Render smoke for Bids → RFIs → Paste RFI flags (punch list #184, sweep A, PR 2): the button
 * counts the parsed paste as it is typed, the import keeps going past a flag that fails, and the
 * flags that did not import stay in the box with the reason.
 */
import {QuickBid,QuickRfi,SharedPreview} from './QuickRfi'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { BidRfiQueue } from './BidRfiQueue'

const prior: unknown[] = []
const inserted: string[] = []
let rfiNumber = 0

vi.mock('../../lib/supabase', () => {
  function reads(data: unknown) {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order']) b[m] = () => b
    b.then = (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok, bad)
    return b
  }
  return {
    supabase: {
      from: (table: string) => ({
        select: () => reads(table === 'bids_rfis' ? prior : []),
        insert: (row: { question?: string }) => {
          if (table !== 'bids_rfis') return Promise.resolve({ data: null, error: null })
          const q = row.question ?? ''
          return {
            select: () => ({
              single: async () => {
                if (q.includes('gas')) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } }
                inserted.push(q)
                rfiNumber += 1
                return { data: { rfi_number: rfiNumber, question: q, sheet_ref: null }, error: null }
              },
            }),
          }
        },
      }),
    },
  }
})

afterEach(() => {
  cleanup()
  prior.length = 0
  inserted.length = 0
})

const BID = { id: 'bid-1', customer_id: null, customers: null } as unknown as BidWithBuilder

describe('Bids → RFIs → Paste RFI flags', () => {
  it('counts the paste, imports past a refused flag, and keeps that flag in the box with the reason', async () => {
    renderWithProviders(<BidRfiQueue bid={BID} authUser={null} />)
    await screen.findByText('No RFIs on this bid yet.')
    fireEvent.click(screen.getByRole('button', { name: 'Paste RFI flags' }))
    const box = screen.getByPlaceholderText(/Paste CountTooling/) as HTMLTextAreaElement
    expect(screen.getByRole('button', { name: 'Import as drafts' }).hasAttribute('disabled')).toBe(true)
    fireEvent.change(box, { target: { value: 'RFI flags\tHartline\nP201\tWhich fixture at 3/B?\nP202\tIs the gas line by others?\nP203\tWho sets the water heater?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Import 3 as drafts' }))
    const failed = await waitFor(() => {
      const el = document.querySelector('[data-rfi-import-failed]')
      if (!el) throw new Error('no failed list yet')
      return el
    })
    // The flag after the refused one still imported.
    expect(inserted).toEqual(['Which fixture at 3/B?', 'Who sets the water heater?'])
    expect(failed.textContent).toContain('1 RFI did not import. It stays here with the reason.')
    expect(failed.textContent).toContain('P202')
    expect(box.value).toBe('P202\tIs the gas line by others?')
    expect(screen.getByRole('button', { name: 'Import 1 as a draft' })).toBeTruthy()
  })
})

it('requires permission and matching bid, keeps private text separate and saves only on request',async()=>{
 const old=HTMLDialogElement.prototype.showModal
 const close=HTMLDialogElement.prototype.close
 HTMLDialogElement.prototype.showModal=function(){this.open=true}
 HTMLDialogElement.prototype.close=function(){this.open=false}
 try{
 renderWithProviders(<><QuickRfi bidId={BID.id}/><QuickBid.Provider value={{bid:BID,user:'u'}}>
 <QuickRfi bidId="other"/><QuickRfi bidId={BID.id} seed="Confirm the inlet?" question="Which inlet?" />
 </QuickBid.Provider></>)
 fireEvent.click(screen.getByRole('button',{name:'Quick RFI'}))
 const submit=screen.getByRole('button',{name:'Save draft in RFIs'})
 await waitFor(()=>expect((submit as HTMLButtonElement).disabled).toBe(false))
 fireEvent.click(screen.getByText('3 · Counts'))
 expect(screen.getByText('Next required · Question')).toBeTruthy()
 fireEvent.click(screen.getByText('2 · Your answer'))
 fireEvent.change(screen.getByLabelText('Your private answer'),{target:{value:'My private rate'}})
 fireEvent.click(screen.getByRole('button',{ name: 'Get confirmation first' }))
 fireEvent.click(screen.getByText('Restore my wording'))
 expect(screen.getByDisplayValue('My private rate')).toBeTruthy()
 expect(inserted).toEqual([])
 fireEvent.click(submit)
 expect(await screen.findByText('Draft saved in RFIs. Nothing sent.')).toBeTruthy()
 expect(inserted).toEqual(['Confirm the inlet?'])
 }finally{cleanup();HTMLDialogElement.prototype.showModal=old;HTMLDialogElement.prototype.close=close}
})


it('previews another RFI after a second, opens it independently and excludes the current draft',async()=>{
 const old=HTMLDialogElement.prototype.showModal
 const close=HTMLDialogElement.prototype.close
 HTMLDialogElement.prototype.showModal=function(){this.open=true}
 HTMLDialogElement.prototype.close=function(){this.open=false}
 try{
  prior.push({id:'a',status:'draft',rfi_number:1,question:'Current question?'},{id:'b',status:'answered',rfi_number:2,question:'Other question?',answer:'Use P2.'})
  renderWithProviders(<BidRfiQueue bid={BID} authUser={{id:'u'}} inspect={{exclude:'a'}} />)
  const button=await screen.findByRole('button',{name:'RFI-2 · Other question?'})
  expect(screen.queryByText(/Current question/)).toBeNull()
  expect(screen.queryByText('Save draft in RFIs')).toBeNull()
  vi.useFakeTimers()
  fireEvent.mouseEnter(button)
  act(()=>{vi.advanceTimersByTime(999)})
  expect(screen.getAllByText(/Use P2/)).toHaveLength(1)
  act(()=>{vi.advanceTimersByTime(1)})
  expect(screen.getAllByText(/Use P2/)).toHaveLength(2)
  fireEvent.click(button)
  expect(screen.getByRole('dialog',{name:'RFI-2'})).toBeTruthy()
  fireEvent.click(screen.getByText('Back to Quick RFI'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(button.isConnected).toBe(true)
 }finally{vi.useRealTimers();cleanup();HTMLDialogElement.prototype.showModal=old;HTMLDialogElement.prototype.close=close}
})

it('lets a shared reader preview both quantities without access to the bid or queue and clears edits',()=>{
 const old=HTMLDialogElement.prototype.showModal
 const close=HTMLDialogElement.prototype.close
 HTMLDialogElement.prototype.showModal=function(){this.open=true}
 HTMLDialogElement.prototype.close=function(){this.open=false}
 try{
  renderWithProviders(<SharedPreview project="Test" question="Include two or five grease stub-ups? P1.1 keynote indicates all five bays but only two branches are shown." />)
  const launch=screen.getByRole('button',{name:'Preview answers'})
  fireEvent.click(launch)
  expect(screen.queryByText(/Save draft|Answer and resume/)).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'All five bays'}))
  fireEvent.click(screen.getByText('3 · Counts'))
  expect(screen.getByText('Proposed quantity · 5 ea')).toBeTruthy()
  fireEvent.click(screen.getByText('4 · Pricing'))
  expect(screen.getByText(/extra three connections, main, fittings/)).toBeTruthy()
  fireEvent.click(screen.getByText('2 · Your answer'))
  fireEvent.click(screen.getByText('Two as drawn'))
  fireEvent.click(screen.getByText('3 · Counts'))
  expect(screen.getByText('Proposed quantity · 2 ea')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('RFI wording'),{target:{value:'Unsaved'}})
  fireEvent.click(screen.getByLabelText('Close preview'))
  fireEvent.click(launch)
  expect(screen.queryByDisplayValue('Unsaved')).toBeNull()
  expect((screen.getByLabelText('Your private answer') as HTMLTextAreaElement).value).toBe('')
  expect(inserted).toEqual([])
 }finally{cleanup();HTMLDialogElement.prototype.showModal=old;HTMLDialogElement.prototype.close=close}
})
