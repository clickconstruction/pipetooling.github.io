// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders, settle } from '../../../test/renderSmokeMocks'
import { CaseActions, PacketHistory, PrintReview, WorkspaceTabs } from './LegalWorkspace'
import type { LegalEntryRow } from '../../../lib/legal/legalMatters'

vi.mock('../../../lib/supabase', async () => {
  const {makeSupabaseStub} = await import('../../../test/renderSmokeMocks')
  return {supabase:makeSupabaseStub()}
})
vi.mock('../../../lib/sent/sentCopiesIo', () => ({
  loadSentPrintsForJobs: async () => null,
}))
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('case workspace', () => {
  it('keeps restricted tabs out and does not hide the ordinary tools', async () => {
    const press = vi.fn()
    renderWithProviders(<WorkspaceTabs tab="overview" themes={false} mail={false} press={press} />)
    await settle()
    expect(screen.queryByRole('tab',{name:'By theme'})).toBeNull()
    expect(screen.queryByRole('tab',{name:'Communications'})).toBeNull()
    fireEvent.click(screen.getByRole('tab',{name:'Firm & costs'}))
    expect(press).toHaveBeenCalledWith('fees_steps')
  })
  it('uses the original request ID and removes the action when the thread is answered', async () => {
    const entry: LegalEntryRow = { id:'q', matter_id:'m', kind:'question', amount:null, body:'Confirm delivery', occurred_on:'2026-10-12',
      acknowledged_at:null, created_at:'2026-10-12', created_by:null, meta:{}, via_portal:true }
    const openRequest = vi.fn()
    const props = { openRequest, timeline: vi.fn(), owner: () => null }
    const view = renderWithProviders(<CaseActions entries={[entry]} {...props}/>)
    await settle()
    fireEvent.click(screen.getByText('Confirm delivery'))
    expect(openRequest).toHaveBeenCalledWith('q')
    view.rerender(<CaseActions entries={[{...entry, acknowledged_at:'2026-10-13'}]} {...props}/>)
    expect(screen.queryByText('Confirm delivery')).toBeNull()
  })
  it('does not report an unreadable print ledger as empty', async () => {
    renderWithProviders(<PacketHistory jobIds={['a','b']}/>)
    await settle()
    fireEvent.click(screen.getByText('Packet copy history'))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
  it('requires a recipient and confirmation, resets on changed inclusions and files the reviewed copy once', async () => {
    const proto = HTMLDialogElement.prototype
    const show = proto.showModal, close = proto.close
    proto.showModal = function () { this.open = true }
    proto.close = function () { this.open = false }
    try {
      const file = vi.fn(() => true)
      const props = { source:'version1', build:(hide: boolean) => hide ? 'totals' : 'ledger', jobs:['One'], held:1, contacts:[],
        recipient:'', file, close:vi.fn(), canFile:true }
      const view = renderWithProviders(<PrintReview {...props}/>)
      await settle()
      const send = screen.getByRole('button',{name:'Print and file copy'}) as HTMLButtonElement
      expect(file).not.toHaveBeenCalled()
      expect(send.disabled).toBe(true)
      fireEvent.change(screen.getByLabelText(/Recipient/),{target:{value:'Reviewer'}})
      const confirm = screen.getByLabelText(/I reviewed/)
      fireEvent.click(confirm)
      expect(send.disabled).toBe(false)
      fireEvent.click(screen.getByLabelText('Invoice and payment details'))
      expect(send.disabled).toBe(true)
      fireEvent.click(confirm)
      fireEvent.click(send)
      fireEvent.click(send)
      expect(file).toHaveBeenCalledTimes(1)
      expect(file).toHaveBeenCalledWith('Reviewer','totals')
      view.rerender(<PrintReview {...props} source="version2"/>)
      await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('changed'))
      expect(screen.queryByText('Print and file copy')).toBeNull()
      view.unmount()
    } finally { proto.showModal = show; proto.close = close }
  })
})
