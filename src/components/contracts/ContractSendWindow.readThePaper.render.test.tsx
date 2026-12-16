// @vitest-environment jsdom
/**
 * Send for signature, two changes from the first live walks.
 *
 * Finding 600: a copy whose words are in no version of its paper (changed for one send, or older than the paper's
 * history) is the only place that holds them. The window says so, **Send it as it went** is the first press, and
 * **Send today's wording** asks once more before it writes over them.
 *
 * Finding 604: **Read the paper** opens the paper's own words as they will go. Words the window holds are drawn at
 * once. A saved copy's are read at the press. While the window asks which wording goes, both are offered.
 *
 * Every name is made up and every word is a placeholder.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { QuickSendPlan } from '../../lib/contractsQuickSend'
import type { QuickSendWordingAsk } from '../../lib/contractsSendWording'
import { ContractSendWindow } from './ContractSendWindow'

const io = vi.hoisted(() => ({ order: [] as string[], copyWords: '<p>The copy’s own placeholder words.</p>' as string, failRead: false }))
vi.mock('../../lib/documents/paperPartyIo', () => ({ readContactForAddress: async () => null }))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  sendPersonPaperForSignature: async (input: { documentId: string }) => {
    io.order.push(`send ${input.documentId}`)
    return { acceptUrl: 'https://x/contract/accept?t=1', emailed: true, emailNote: null }
  },
  materializeQuickSendRow: async (pending: { plan: { kind: string; docId?: string; source: { signingBodyHtml: string | null } } }) => {
    io.order.push(`write ${pending.plan.kind} ${pending.plan.docId ?? 'new'} ${pending.plan.source.signingBodyHtml}`)
    return pending.plan.docId ?? 'new-row'
  },
  readPortalSlugIfLive: async () => null,
  readKeptSigner: async () => ({ name: '', title: '', email: '' }),
  readPaperWords: async (docId: string) => {
    io.order.push(`read ${docId}`)
    if (io.failRead) throw new Error('The paper’s row did not answer.')
    return { body: io.copyWords, format: 'html' }
  },
}))

const SOURCE = { kind: 'book' as const, appliedTemplateDocumentId: 'book-1', signingBodyHtml: '<p>Today’s placeholder words.</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null }
const ASK: QuickSendWordingAsk = { docId: 'copy-1', source: SOURCE }
const ASK_NO_VERSION: QuickSendWordingAsk = { docId: 'copy-1', source: SOURCE, wordsInNoVersion: true }

function open(props: { wordingAsk?: QuickSendWordingAsk | null; plan?: QuickSendPlan | null; docId?: string | null; paperWords?: { body: string | null; format: string } | null; onSent?: (sent: { docId: string }) => void }) {
  return renderWithProviders(
    <ContractSendWindow
      target={{ personName: 'Lee Tran', documentName: 'Vendor NDA' }}
      docId={props.docId === undefined ? 'copy-1' : props.docId}
      quickSendPlan={props.plan === undefined ? { kind: 'reuse', docId: 'copy-1' } : props.plan}
      wordingAsk={props.wordingAsk ?? null}
      paperWords={props.paperWords ?? null}
      initialEmail="lee@example.com"
      initialSignerName="Lee Tran"
      sender={{ name: 'Grace Hale', email: 'grace@example.com' }}
      personId={null}
      onClose={() => {}}
      onSent={props.onSent ?? (() => {})}
    />,
  )
}

beforeEach(() => {
  io.order = []
  io.copyWords = '<p>The copy’s own placeholder words.</p>'
  io.failRead = false
})
afterEach(() => cleanup())

describe('ContractSendWindow · a copy whose words are in no version of the paper', () => {
  it('says so, and Send it as it went is the first press', async () => {
    open({ wordingAsk: ASK_NO_VERSION })
    const note = await screen.findByTestId('contract-send-wording')
    expect(note.textContent).toContain('This copy’s words are in no version of the paper. Today’s wording would replace them, and nothing else keeps them.')
    expect(note.textContent).not.toContain('older words')
    const asWent = screen.getByRole('button', { name: 'Send it as it went' })
    const today = screen.getByRole('button', { name: 'Send today’s wording' })
    expect(asWent.compareDocumentPosition(today) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(io.order).toEqual([])
  })

  it('Send it as it went writes no words and sends the copy as it is', async () => {
    const onSent = vi.fn()
    open({ wordingAsk: ASK_NO_VERSION, onSent })
    fireEvent.click(await screen.findByRole('button', { name: 'Send it as it went' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    expect(io.order).toEqual(['send copy-1'])
  })

  it('Send today’s wording asks once more and writes nothing until the second press', async () => {
    const onSent = vi.fn()
    open({ wordingAsk: ASK_NO_VERSION, onSent })
    fireEvent.click(await screen.findByRole('button', { name: 'Send today’s wording' }))
    expect(screen.getByTestId('contract-send-wording-replace').textContent).toBe('Replace this copy’s words with today’s wording? Its own words will be gone.')
    expect(io.order).toEqual([])
    expect(onSent).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Send today’s wording' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Replace its words and send' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    expect(io.order).toEqual(['write fill copy-1 <p>Today’s placeholder words.</p>', 'send copy-1'])
  })

  it('Keep its words goes back to the two presses and writes nothing', async () => {
    open({ wordingAsk: ASK_NO_VERSION })
    fireEvent.click(await screen.findByRole('button', { name: 'Send today’s wording' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep its words' }))
    expect(screen.queryByTestId('contract-send-wording-replace')).toBeNull()
    expect(screen.getByRole('button', { name: 'Send it as it went' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Send today’s wording' })).toBeTruthy()
    expect(io.order).toEqual([])
  })

  it('a copy that names a version is asked as before: today’s wording sends at one press', async () => {
    const onSent = vi.fn()
    open({ wordingAsk: ASK, onSent })
    fireEvent.click(await screen.findByRole('button', { name: 'Send today’s wording' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('contract-send-wording-replace')).toBeNull()
    expect(io.order).toEqual(['write fill copy-1 <p>Today’s placeholder words.</p>', 'send copy-1'])
  })
})

describe('ContractSendWindow · Read the paper', () => {
  it('draws a blank nobody fills as the line the signer reads, and names what each line stands for (v2.9281)', async () => {
    open({ plan: { kind: 'insert', source: { ...SOURCE, signingBodyHtml: '<p>Company: [Company legal name]</p><p>Site: [address]</p>' } }, docId: null })
    fireEvent.click(await screen.findByRole('button', { name: 'Read the paper' }))
    expect(screen.getByTestId('contract-send-paper-words').textContent).toBe('Company: __________________Site: __________________')
    expect(screen.getByTestId('contract-send-ruled-blanks').textContent).toBe('The signer reads a line to write on for each of these 2 blanks: Company legal name and address. Nothing fills them.')
  })

  it('says nothing of lines under a paper with no such blank', async () => {
    open({ plan: { kind: 'insert', source: { ...SOURCE, signingBodyHtml: '<p>Section 4. [Reserved]</p>' } }, docId: null })
    fireEvent.click(await screen.findByRole('button', { name: 'Read the paper' }))
    expect(screen.getByTestId('contract-send-paper-words').textContent).toBe('Section 4. [Reserved]')
    expect(screen.queryByTestId('contract-send-ruled-blanks')).toBeNull()
  })

  it('a first send shows its plan’s words at once, a change for this send among them, and reads no row', async () => {
    open({ plan: { kind: 'insert', source: { ...SOURCE, signingBodyHtml: '<p>Changed for ZZ Test Supply alone.</p>' } }, docId: null })
    const press = await screen.findByRole('button', { name: 'Read the paper' })
    expect(press.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(press)
    expect(screen.getByRole('region', { name: 'The paper as it will go' })).toBeTruthy()
    expect(screen.getByTestId('contract-send-paper-words').textContent).toBe('Changed for ZZ Test Supply alone.')
    expect(io.order).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Close the paper' }))
    expect(screen.queryByTestId('contract-send-paper-words')).toBeNull()
  })

  it('a company’s first send shows the words its caller holds', async () => {
    open({ plan: null, docId: null, paperWords: { body: 'The library’s placeholder words.', format: 'plain' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Read the paper' }))
    expect(screen.getByTestId('contract-send-paper-words').textContent).toContain('The library’s placeholder words.')
    expect(io.order).toEqual([])
  })

  it('a paper sent again reads its own copy at the press, and again at the next opening', async () => {
    open({ plan: null })
    const press = await screen.findByRole('button', { name: 'Read the paper' })
    expect(io.order).toEqual([])
    fireEvent.click(press)
    expect(await screen.findByTestId('contract-send-paper-words')).toBeTruthy()
    expect(screen.getByTestId('contract-send-paper-words').textContent).toBe('The copy’s own placeholder words.')
    fireEvent.click(screen.getByRole('button', { name: 'Close the paper' }))
    io.copyWords = '<p>Rewritten placeholder words.</p>'
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await waitFor(() => expect(screen.getByTestId('contract-send-paper-words').textContent).toBe('Rewritten placeholder words.'))
    expect(io.order).toEqual(['read copy-1', 'read copy-1'])
  })

  it('while the window asks which wording goes, it offers both, the copy as it went first', async () => {
    open({ wordingAsk: ASK_NO_VERSION })
    fireEvent.click(await screen.findByRole('button', { name: 'Read the paper' }))
    expect(screen.getByRole('region', { name: 'The paper, both ways' })).toBeTruthy()
    const asWent = screen.getByRole('button', { name: 'As it went' })
    const today = screen.getByRole('button', { name: 'Today’s wording' })
    expect(asWent.getAttribute('aria-pressed')).toBe('true')
    expect((await screen.findByTestId('contract-send-paper-words')).textContent).toBe('The copy’s own placeholder words.')
    fireEvent.click(today)
    expect(today.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('contract-send-paper-words').textContent).toBe('Today’s placeholder words.')
    // Reading either wording sends nothing and writes nothing.
    expect(io.order).toEqual(['read copy-1'])
  })

  it('a read that fails says why and offers Try again', async () => {
    io.failRead = true
    open({ plan: null })
    fireEvent.click(await screen.findByRole('button', { name: 'Read the paper' }))
    expect((await screen.findByRole('alert')).textContent).toContain('The paper’s row did not answer.')
    io.failRead = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect((await screen.findByTestId('contract-send-paper-words')).textContent).toBe('The copy’s own placeholder words.')
  })

  it('a saved copy with no words of its own says so', async () => {
    io.copyWords = ''
    open({ plan: null })
    fireEvent.click(await screen.findByRole('button', { name: 'Read the paper' }))
    expect(await screen.findByText('This paper has no words of its own to show. Its signer opens a form or a link.')).toBeTruthy()
  })

  it('a send with nothing to read draws no press', async () => {
    open({ plan: { kind: 'insert', source: { ...SOURCE, signingBodyHtml: null } }, docId: null })
    expect(await screen.findByRole('button', { name: 'Send email' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Read the paper' })).toBeNull()
  })
})
