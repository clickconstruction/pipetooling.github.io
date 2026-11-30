// @vitest-environment jsdom
/**
 * Send for signature, which words go (the contract editor's change 3): when the copy the send lands on holds words
 * that differ from the Contract library's today, the window says so and asks with two presses, today's wording first.
 * **Send today's wording** writes the library's words onto that same copy and then sends it. **Send it as it went**
 * writes nothing. A send that asks nothing is as it was. Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { QuickSendPlan } from '../../lib/contractsQuickSend'
import type { QuickSendWordingAsk } from '../../lib/contractsSendWording'
import { ContractSendWindow } from './ContractSendWindow'

const io = vi.hoisted(() => ({ order: [] as string[], emailed: true, failSend: false }))
vi.mock('../../lib/documents/paperPartyIo', () => ({ readContactForAddress: async () => null }))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  sendPersonPaperForSignature: async (input: { documentId: string }) => {
    io.order.push(`send ${input.documentId}`)
    if (io.failSend) throw new Error('The send function did not answer.')
    return { acceptUrl: 'https://x/contract/accept?t=1', emailed: io.emailed, emailNote: io.emailed ? null : 'The mail service refused the address.' }
  },
  materializeQuickSendRow: async (pending: { plan: { kind: string; docId?: string; source: { signingBodyHtml: string | null; appliedTemplateDocumentId?: string } } }) => {
    io.order.push(`write ${pending.plan.kind} ${pending.plan.docId ?? 'new'} ${pending.plan.source.signingBodyHtml} ${pending.plan.source.appliedTemplateDocumentId ?? ''}`)
    return pending.plan.docId ?? 'new-row'
  },
  readPortalSlugIfLive: async () => null,
  readKeptSigner: async () => ({ name: '', title: '', email: '' }),
}))

const SOURCE = { kind: 'book' as const, appliedTemplateDocumentId: 'book-1', signingBodyHtml: '<p>Today’s placeholder words.</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null }
const ASK: QuickSendWordingAsk = { docId: 'copy-1', source: SOURCE }

function open(props: { wordingAsk?: QuickSendWordingAsk | null; plan?: QuickSendPlan | null; docId?: string | null; again?: boolean; onSent?: (sent: { docId: string }) => void; onRowWritten?: (id: string) => void }) {
  return renderWithProviders(
    <ContractSendWindow
      target={{ personName: 'Lee Tran', documentName: 'Vendor NDA' }}
      docId={props.docId === undefined ? 'copy-1' : props.docId}
      quickSendPlan={props.plan === undefined ? { kind: 'reuse', docId: 'copy-1' } : props.plan}
      wordingAsk={props.wordingAsk ?? null}
      again={props.again ?? false}
      initialEmail="lee@example.com"
      initialSignerName="Lee Tran"
      sender={{ name: 'Grace Hale', email: 'grace@example.com' }}
      personId={null}
      onClose={() => {}}
      onRowWritten={props.onRowWritten}
      onSent={props.onSent ?? (() => {})}
    />,
  )
}

beforeEach(() => {
  io.order = []
  io.emailed = true
  io.failSend = false
})
afterEach(() => cleanup())

describe('ContractSendWindow · which words go', () => {
  it('a copy whose words differ draws the line and two presses, today’s wording first, and no plain Send email', async () => {
    open({ wordingAsk: ASK })
    const note = await screen.findByTestId('contract-send-wording')
    expect(note.textContent).toContain('The copy they hold has older words than the Contract library has today. Pick which words to send.')
    const today = screen.getByRole('button', { name: 'Send today’s wording' })
    const asWent = screen.getByRole('button', { name: 'Send it as it went' })
    // The first press is today's wording: it comes before the other in the window.
    expect(today.compareDocumentPosition(asWent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send email' })).toBeNull()
    expect(io.order).toEqual([])
  })

  it('Send today’s wording writes the library’s words onto the same copy, makes no second row, then sends that copy', async () => {
    const onSent = vi.fn()
    const onRowWritten = vi.fn()
    open({ wordingAsk: ASK, onSent, onRowWritten })
    fireEvent.click(await screen.findByRole('button', { name: 'Send today’s wording' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    expect(io.order).toEqual(['write fill copy-1 <p>Today’s placeholder words.</p> book-1', 'send copy-1'])
    expect(onSent.mock.calls[0]![0]).toMatchObject({ docId: 'copy-1', emailed: true })
    expect(onRowWritten).toHaveBeenCalledWith('copy-1')
  })

  it('Send it as it went writes no words and sends the copy as it is', async () => {
    const onSent = vi.fn()
    open({ wordingAsk: ASK, onSent })
    fireEvent.click(await screen.findByRole('button', { name: 'Send it as it went' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    expect(io.order).toEqual(['send copy-1'])
  })

  it('a copy that is out and goes again is asked the same way', async () => {
    const onSent = vi.fn()
    open({ wordingAsk: ASK, plan: null, again: true, onSent })
    expect(await screen.findByTestId('contract-send-wording')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send the email again' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Send today’s wording' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    expect(io.order).toEqual(['write fill copy-1 <p>Today’s placeholder words.</p> book-1', 'send copy-1'])
  })

  it('once today’s wording is written, a send that fails asks nothing a second time and writes nothing again', async () => {
    io.failSend = true
    open({ wordingAsk: ASK })
    fireEvent.click(await screen.findByRole('button', { name: 'Send today’s wording' }))
    expect(await screen.findByText(/The send function did not answer/)).toBeTruthy()
    expect(screen.queryByTestId('contract-send-wording')).toBeNull()
    io.failSend = false
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(io.order).toEqual(['write fill copy-1 <p>Today’s placeholder words.</p> book-1', 'send copy-1', 'send copy-1']))
  })

  it('a send as it went whose email is refused does not ask which words go again: one press sends the same copy again (finding 605)', async () => {
    io.emailed = false
    open({ wordingAsk: ASK, again: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Send it as it went' }))
    // The email did not go: the window stays, says so, and the choice of words is gone with its amber line.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Send today’s wording' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send it as it went' })).toBeNull()
    expect(screen.queryByTestId('contract-send-wording')).toBeNull()
    expect(io.order).toEqual(['send copy-1'])
    // One press is left to send, and it sends that same copy with no words written.
    io.emailed = true
    fireEvent.click(screen.getByRole('button', { name: 'Send the email again' }))
    await waitFor(() => expect(io.order).toEqual(['send copy-1', 'send copy-1']))
  })

  it('today’s wording whose email is refused is the same: the words are written once, and one press sends again', async () => {
    io.emailed = false
    open({ wordingAsk: ASK, again: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Send today’s wording' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Send today’s wording' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send it as it went' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Send the email again' }))
    await waitFor(() => expect(io.order.filter((o) => o.startsWith('send '))).toHaveLength(2))
    expect(io.order.filter((o) => o.startsWith('write '))).toHaveLength(1)
  })

  it('the same words, or a send that reuses a copy with nothing to ask, draw neither press', async () => {
    open({ wordingAsk: null })
    expect(await screen.findByRole('button', { name: 'Send email' })).toBeTruthy()
    expect(screen.queryByTestId('contract-send-wording')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send today’s wording' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send it as it went' })).toBeNull()
  })

  it('a first send draws neither press and writes its own row once', async () => {
    const onSent = vi.fn()
    open({ wordingAsk: null, plan: { kind: 'insert', source: SOURCE }, docId: null, onSent })
    expect(screen.queryByTestId('contract-send-wording')).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    expect(io.order).toEqual(['write insert new <p>Today’s placeholder words.</p> book-1', 'send new-row'])
  })
})
