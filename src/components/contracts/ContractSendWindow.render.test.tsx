// @vitest-environment jsdom
/**
 * Send for signature, the one window that emails a person's paper: it opens on the roster's address, refuses an address
 * that is not one before anything is sent, sends through the one sender, writes a quick-send pick's row only once Send
 * email is pressed and keeps that row for a second try, and says so when the paper is sent again. Since punch list #403
 * it also takes who signs: it opens on the person the paper is filed under, or on the signer the paper kept, and sends
 * the name and the title with the address.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { ContractSendWindow } from './ContractSendWindow'

const io = vi.hoisted(() => ({
  sends: [] as Array<Record<string, unknown>>,
  writes: [] as Array<Record<string, unknown>>,
  fail: null as null | Error,
  /** What the mail service said, when the link was made and the mail did not go. */
  notEmailed: null as null | string,
  kept: { name: '', title: '', email: '' },
  keptReads: [] as string[],
  keptFails: false,
  /** Whose a typed address already is, and the addresses that were looked up. */
  known: null as null | { contactId: string; name: string; party: string },
  lookedUp: [] as string[],
  /** What the look-up throws, when it fails. */
  lookUpFails: null as unknown,
  /** Who signs, as Show a code to scan writes it on the row before the link is made. */
  signerWrites: [] as Array<Record<string, unknown>>,
  signerWriteFails: false,
}))
vi.mock('../../lib/documents/paperPartyIo', () => ({
  readContactForAddress: async (email: string) => {
    io.lookedUp.push(email)
    if (io.lookUpFails) throw io.lookUpFails
    return io.known
  },
}))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  sendPersonPaperForSignature: async (input: Record<string, unknown>) => {
    io.sends.push(input)
    if (io.fail) throw io.fail
    if (io.notEmailed) return { acceptUrl: 'https://x/contract/accept?t=1', emailed: false, emailNote: io.notEmailed }
    return { acceptUrl: 'https://x/contract/accept?t=1', emailed: true, emailNote: null }
  },
  materializeQuickSendRow: async (pending: Record<string, unknown>) => {
    io.writes.push(pending)
    return 'new-row'
  },
  readPortalSlugIfLive: async () => null,
  writePaperSigner: async (documentId: string, signer: Record<string, unknown>) => {
    io.signerWrites.push({ documentId, ...signer })
    if (io.signerWriteFails) throw new Error('The row refused it.')
  },
  readKeptSigner: async (documentId: string) => {
    io.keptReads.push(documentId)
    if (io.keptFails) throw new Error('The paper did not read.')
    return io.kept
  },
}))

// The signing link's window is its own file's to test: here it says what it was opened on, and its button closes it.
vi.mock('./SigningLinkWindow', () => ({
  SigningLinkWindow: (p: { url: string; documentId: string; paperName: string; withName: string | null; before: string | null | undefined; first?: boolean; againLabel?: string | null; pressLabel: string; onClose: () => void }) => (
    <div data-testid="signing-link-window" data-again-label={p.againLabel ?? ''}>
      {`${p.url}|${p.documentId}|${p.paperName}|${p.withName}|${p.first ? 'first' : 'again'}|${p.pressLabel}`}
      <button type="button" onClick={p.onClose}>
        fake close
      </button>
    </div>
  ),
}))

/** Every name and address here is made up. */
const target = { personName: 'Priya Nair', documentName: 'Employee handbook' }
const base = { target, docId: 'd1', initialEmail: 'priya@example.com', sender: { name: 'Grace Hale', email: 'grace@example.com' }, personId: null }

beforeEach(() => {
  io.sends = []
  io.writes = []
  io.fail = null
  io.notEmailed = null
  io.kept = { name: '', title: '', email: '' }
  io.keptReads = []
  io.keptFails = false
  io.known = null
  io.lookedUp = []
  io.lookUpFails = null
  io.signerWrites = []
  io.signerWriteFails = false
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('ContractSendWindow', () => {
  it('opens on the roster’s address and sends the saved paper by email', async () => {
    const onSent = vi.fn()
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={onSent} />)
    expect(screen.getByRole('dialog', { name: 'Send for signature' })).toBeTruthy()
    expect((screen.getByLabelText('Signer email') as HTMLInputElement).value).toBe('priya@example.com')
    expect(screen.queryByTestId('contract-send-again-note')).toBeNull()
    fireEvent.change(screen.getByLabelText('Email subject (optional)'), { target: { value: 'Please sign' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledWith({ docId: 'd1', emailed: true, planKind: null }))
    expect(io.sends).toEqual([{ documentId: 'd1', mode: 'email', signerEmail: 'priya@example.com', signerName: 'Priya Nair', signerTitle: '', subject: 'Please sign', intro: '' }])
    expect(io.writes).toEqual([])
    expect(await screen.findByText('Signing link emailed.')).toBeTruthy()
  })

  it('opens Signer name on the person the paper is filed under, with no title, and says both are kept', () => {
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    expect((screen.getByLabelText('Signer name') as HTMLInputElement).value).toBe('Priya Nair')
    expect((screen.getByLabelText('Title (optional)') as HTMLInputElement).value).toBe('')
    expect(screen.getByTestId('contract-send-signer-kept').textContent).toBe('The name and the address are kept on the paper.')
  })

  it('sends the name and the title the office typed', async () => {
    const onSent = vi.fn()
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={onSent} />)
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: 'Priya R. Nair' } })
    fireEvent.change(screen.getByLabelText('Title (optional)'), { target: { value: 'Lead installer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(io.sends[0]).toMatchObject({ signerName: 'Priya R. Nair', signerTitle: 'Lead installer', signerEmail: 'priya@example.com' })
  })

  it('refuses a send with nobody named to sign, before the address is looked at', async () => {
    renderWithProviders(<ContractSendWindow {...base} initialEmail="" onClose={() => {}} onSent={() => {}} />)
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Enter the name of the person who signs.')
    expect(io.sends).toEqual([])
  })

  it('draws a refusal at the foot, after the email preview and right above the Send email press', async () => {
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: '' } })
    const sendButton = screen.getByRole('button', { name: 'Send email' })
    fireEvent.click(sendButton)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Enter the name of the person who signs.')
    // The window scrolls and the press is at its foot: words under the heading are off the screen when it is pressed.
    const preview = screen.getByTitle('Contract email preview')
    expect(preview.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(alert.compareDocumentPosition(sendButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // One alert, never a second copy left under the heading.
    expect(screen.getAllByRole('alert').length).toBe(1)
  })

  it('opens on the signer the caller read with the paper, and reads nothing itself', () => {
    renderWithProviders(<ContractSendWindow {...base} initialSignerName="Luis Ortega" initialSignerTitle="Owner" onClose={() => {}} onSent={() => {}} />)
    expect((screen.getByLabelText('Signer name') as HTMLInputElement).value).toBe('Luis Ortega')
    expect((screen.getByLabelText('Title (optional)') as HTMLInputElement).value).toBe('Owner')
    expect(io.keptReads).toEqual([])
  })

  it('reads the signer a saved paper kept when the caller passed none, and keeps the roster’s address', async () => {
    io.kept = { name: 'Luis Ortega', title: 'Owner', email: 'luis@elsewhere.example' }
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    await waitFor(() => expect((screen.getByLabelText('Signer name') as HTMLInputElement).value).toBe('Luis Ortega'))
    expect(io.keptReads).toEqual(['d1'])
    expect((screen.getByLabelText('Title (optional)') as HTMLInputElement).value).toBe('Owner')
    expect((screen.getByLabelText('Signer email') as HTMLInputElement).value).toBe('priya@example.com')
  })

  it('fills an empty address box with the address the paper kept', async () => {
    io.kept = { name: '', title: '', email: 'luis@elsewhere.example' }
    renderWithProviders(<ContractSendWindow {...base} initialEmail="" onClose={() => {}} onSent={() => {}} />)
    await waitFor(() => expect((screen.getByLabelText('Signer email') as HTMLInputElement).value).toBe('luis@elsewhere.example'))
    // Nobody was kept, so the name stays the person the paper is filed under.
    expect((screen.getByLabelText('Signer name') as HTMLInputElement).value).toBe('Priya Nair')
  })

  it('never lands a kept name over what the office typed', async () => {
    io.kept = { name: 'Luis Ortega', title: 'Owner', email: '' }
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: 'Someone Else' } })
    await waitFor(() => expect((screen.getByLabelText('Title (optional)') as HTMLInputElement).value).toBe('Owner'))
    expect((screen.getByLabelText('Signer name') as HTMLInputElement).value).toBe('Someone Else')
  })

  it('a kept signer that fails to read leaves the boxes as they opened', async () => {
    io.keptFails = true
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    await waitFor(() => expect(io.keptReads).toEqual(['d1']))
    expect((screen.getByLabelText('Signer name') as HTMLInputElement).value).toBe('Priya Nair')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a quick-send pick has no saved paper, so nothing is read', () => {
    const plan = { kind: 'insert' as const, source: { kind: 'book' as const, appliedTemplateDocumentId: 'b1', signingBodyHtml: '<p>x</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } }
    renderWithProviders(<ContractSendWindow {...base} docId={null} quickSendPlan={plan} onClose={() => {}} onSent={() => {}} />)
    expect(io.keptReads).toEqual([])
    expect((screen.getByLabelText('Signer name') as HTMLInputElement).value).toBe('Priya Nair')
  })

  it('refuses an address that is not one, and sends nothing', async () => {
    renderWithProviders(<ContractSendWindow {...base} initialEmail="" onClose={() => {}} onSent={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Enter a valid signer email.')
    fireEvent.change(screen.getByLabelText('Signer email'), { target: { value: 'not-an-email' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Enter a valid email address.'))
    expect(io.sends).toEqual([])
  })

  it('keeps its presses in view at the foot while the form scrolls, with a refusal beside them (finding 688)', async () => {
    io.fail = new Error('Could not activate signing link')
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    const foot = screen.getByTestId('contract-send-foot')
    expect(foot.style.position).toBe('sticky')
    expect(foot.style.bottom).toBe('0px')
    // It stands on the window's own surface, so the form scrolls under it and not through it.
    expect(foot.style.background).toBe('var(--surface)')
    for (const name of ['Cancel', 'Show a code to scan', 'Send email']) expect(foot.contains(screen.getByRole('button', { name })), name).toBe(true)
    // It is a child of the window that scrolls, which is what it sticks to.
    expect(foot.parentElement).toBe(screen.getByRole('dialog', { name: 'Send for signature' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    expect(foot.contains(await screen.findByRole('alert'))).toBe(true)
  })

  it('draws Send email as tall as the presses beside it: a filled press keeps a clear border of its own (finding 751)', () => {
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    const send = screen.getByRole('button', { name: 'Send email' })
    // It stood 34 px beside 36: the outlined presses have a 1 px border and it had none.
    expect(send.style.borderTopWidth).toBe('1px')
    expect(send.style.borderBottomWidth).toBe('1px')
    expect(send.style.borderTopColor).toBe('transparent')
    // The same padding as its neighbours, so the border was the whole difference.
    for (const name of ['Cancel', 'Show a code to scan', 'Send email']) expect(screen.getByRole('button', { name }).style.padding, name).toBe('0.5rem 1rem')
  })

  it('says under Signer email that a code needs none for someone on file, and only where the code’s press stands (finding 690)', () => {
    const HINT = 'Leave it empty to show a code to someone on file.'
    const first = renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    expect(screen.getByTestId('contract-send-email-hint').textContent).toBe(HINT)
    first.unmount()
    // A paper that is already out has no code press here, so no such line.
    const again = renderWithProviders(<ContractSendWindow {...base} again onClose={() => {}} onSent={() => {}} />)
    expect(screen.queryByTestId('contract-send-email-hint')).toBeNull()
    again.unmount()
    // Someone on no list needs their email typed: their record starts from the address.
    renderWithProviders(<ContractSendWindow {...base} target={{ personName: '', documentName: 'Mutual secrecy agreement' }} docId={null} party={{ name: '', unlisted: true, keepWith: null }} preparePartyPaper={async () => 'p1'} initialEmail="" initialSignerName="" onClose={() => {}} onSent={() => {}} />)
    expect(screen.queryByTestId('contract-send-email-hint')).toBeNull()
  })

  it('tells the page a row was written by Show a code to scan, so nothing says Send email was pressed (finding 689)', async () => {
    const plan = { kind: 'insert' as const, source: { kind: 'book' as const, appliedTemplateDocumentId: 'b1', signingBodyHtml: '<p>x</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } }
    const onRowWritten = vi.fn()
    renderWithProviders(<ContractSendWindow {...base} docId={null} quickSendPlan={plan} onClose={() => {}} onRowWritten={onRowWritten} onSent={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show a code to scan' }))
    await screen.findByTestId('signing-link-window')
    expect(onRowWritten).toHaveBeenCalledWith('new-row', 'code')
  })

  it('writes a quick-send pick’s row only on Send email, and a second try sends that same row', async () => {
    const plan = { kind: 'insert' as const, source: { kind: 'book' as const, appliedTemplateDocumentId: 'b1', signingBodyHtml: '<p>x</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } }
    const onRowWritten = vi.fn()
    const onSent = vi.fn()
    io.fail = new Error('Could not activate signing link')
    renderWithProviders(<ContractSendWindow {...base} docId={null} quickSendPlan={plan} onClose={() => {}} onRowWritten={onRowWritten} onSent={onSent} />)
    expect(io.writes).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Could not activate signing link')
    expect(onRowWritten).toHaveBeenCalledWith('new-row')
    expect(onSent).not.toHaveBeenCalled()
    io.fail = null
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledWith({ docId: 'new-row', emailed: true, planKind: 'insert' }))
    // One row was written, and both tries went to it.
    expect(io.writes.length).toBe(1)
    expect(io.sends.map((s) => s.documentId)).toEqual(['new-row', 'new-row'])
  })

  it('sent again, it says so, and that the link sent before stops working', () => {
    renderWithProviders(<ContractSendWindow {...base} again onClose={() => {}} onSent={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Send again' })).toBeTruthy()
    expect(screen.getByTestId('contract-send-again-note').textContent).toBe('Employee handbook goes to Priya Nair again, with a new signing link. The link sent before stops working.')
    expect(screen.getByRole('button', { name: 'Send the email again' })).toBeTruthy()
  })

  it('a paper that is out and was never emailed says this is the first email, and its press is Send email (finding 695)', () => {
    renderWithProviders(<ContractSendWindow {...base} again firstEmail initialEmail="" onClose={() => {}} onSent={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Send again' })).toBeTruthy()
    expect(screen.getByTestId('contract-send-again-note').textContent).toBe('Employee handbook has not been emailed to Priya Nair yet. This is the first email. The link made before stops working.')
    expect(screen.getByRole('button', { name: 'Send email' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send the email again' })).toBeNull()
  })

  it('Cancel closes and sends nothing', () => {
    const onClose = vi.fn()
    renderWithProviders(<ContractSendWindow {...base} onClose={onClose} onSent={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
    expect(io.sends).toEqual([])
  })

  // ── An outside party's paper (punch list #403, step 3) ──────────────────────────────────────────────────────────────

  const partyTarget = { personName: 'Lena Park', documentName: 'Mutual secrecy agreement' }
  const rep = { name: 'Tallgrass Supply Co.', unlisted: false, keepWith: null }

  it('draws the site’s line it is handed right under who the paper is with (punch list #439)', () => {
    renderWithProviders(
      <ContractSendWindow {...base} target={partyTarget} docId={null} party={rep} preparePartyPaper={async () => 'party-row'} initialEmail="lena@tallgrass.example" siteSlot={<p data-testid="handed-site">This paper names no site.</p>} onClose={() => {}} onSent={() => {}} />,
    )
    const hint = screen.getByTestId('contract-send-party')
    expect(hint.nextElementSibling).toBe(screen.getByTestId('handed-site'))
  })

  it('a party’s paper says who it is with and what it will say, and sends the business the signer signs for', async () => {
    const prepare = vi.fn(async () => 'party-row')
    const onSent = vi.fn()
    renderWithProviders(
      <ContractSendWindow {...base} target={partyTarget} docId={null} party={rep} preparePartyPaper={prepare} initialEmail="lena@tallgrass.example" initialSignerName="Lena Park" initialSignerTitle="Branch manager" onClose={() => {}} onSent={onSent} />,
    )
    expect(screen.getByTestId('contract-send-party').textContent).toBe('Mutual secrecy agreement · Tallgrass Supply Co.')
    expect(screen.getByTestId('contract-send-says').textContent).toBe('The paper will say: Lena Park, Branch manager, signing for Tallgrass Supply Co.')
    // A person on file was picked: there is no company to type and nobody new to keep.
    expect(screen.queryByLabelText('Company (optional)')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(io.lookedUp).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledWith({ docId: 'party-row', emailed: true, planKind: null }))
    // The party's paper is written at Send, through the caller, and never as a quick-send row.
    expect(prepare).toHaveBeenCalledWith({ signerName: 'Lena Park', signerEmail: 'lena@tallgrass.example', typedCompany: '', keep: false })
    expect(io.writes).toEqual([])
    expect(io.sends).toEqual([{ documentId: 'party-row', mode: 'email', signerEmail: 'lena@tallgrass.example', signerName: 'Lena Park', signerTitle: 'Branch manager', signingFor: 'Tallgrass Supply Co.', subject: '', intro: '' }])
  })

  it('a company with nobody on file: the typed signer is kept with it unless the office unticks', async () => {
    const prepare = vi.fn(async () => 'party-row')
    renderWithProviders(
      <ContractSendWindow {...base} target={{ personName: '', documentName: 'Mutual secrecy agreement' }} docId={null} party={{ name: 'Tallgrass Homes', unlisted: false, keepWith: 'Tallgrass Homes' }} preparePartyPaper={prepare} initialEmail="" initialSignerName="" onClose={() => {}} onSent={() => {}} />,
    )
    // Nobody is named yet, so there is nobody to keep and nothing for the paper to say.
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByTestId('contract-send-says')).toBeNull()
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: 'Wren Castillo' } })
    fireEvent.change(screen.getByLabelText('Title (optional)'), { target: { value: 'Owner' } })
    fireEvent.change(screen.getByLabelText('Signer email'), { target: { value: 'wren@tallgrasshomes.example' } })
    const tick = screen.getByRole('checkbox', { name: /Keep Wren Castillo with Tallgrass Homes/ }) as HTMLInputElement
    expect(tick.checked).toBe(true)
    // Finding 523: the tick says its own name outright, for a reader that does not take a name from the label around a box.
    expect(tick.getAttribute('aria-label')).toBe('Keep Wren Castillo with Tallgrass Homes')
    expect(screen.getByTestId('contract-send-says').textContent).toBe('The paper will say: Wren Castillo, Owner, signing for Tallgrass Homes.')
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(prepare).toHaveBeenCalledWith({ signerName: 'Wren Castillo', signerEmail: 'wren@tallgrasshomes.example', typedCompany: '', keep: true }))
  })

  it('unticked, the signer is sent the paper and not kept', async () => {
    const prepare = vi.fn(async () => 'party-row')
    renderWithProviders(
      <ContractSendWindow {...base} target={{ personName: '', documentName: 'Mutual secrecy agreement' }} docId={null} party={{ name: 'Tallgrass Homes', unlisted: false, keepWith: 'Tallgrass Homes' }} preparePartyPaper={prepare} initialEmail="wren@tallgrasshomes.example" initialSignerName="Wren Castillo" onClose={() => {}} onSent={() => {}} />,
    )
    fireEvent.click(screen.getByRole('checkbox', { name: /Keep Wren Castillo with Tallgrass Homes/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(prepare).toHaveBeenCalledWith(expect.objectContaining({ keep: false })))
  })

  const unlisted = { name: '', unlisted: true, keepWith: null }

  it('someone on no list: the window takes their company, and the paper says who they sign for', async () => {
    const prepare = vi.fn(async () => 'party-row')
    renderWithProviders(<ContractSendWindow {...base} target={{ personName: '', documentName: 'Mutual secrecy agreement' }} docId={null} party={unlisted} preparePartyPaper={prepare} initialEmail="" initialSignerName="" onClose={() => {}} onSent={() => {}} />)
    expect(screen.getByTestId('contract-send-party').textContent).toBe('Mutual secrecy agreement · not on a list')
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: 'Noor Haddad' } })
    fireEvent.change(screen.getByLabelText('Title (optional)'), { target: { value: 'Structural engineer' } })
    expect(screen.getByTestId('contract-send-says').textContent).toBe('The paper will say: Noor Haddad, Structural engineer.')
    fireEvent.change(screen.getByLabelText('Company (optional)'), { target: { value: 'Haddad Engineering' } })
    expect(screen.getByTestId('contract-send-says').textContent).toBe('The paper will say: Noor Haddad, Structural engineer, signing for Haddad Engineering.')
    fireEvent.change(screen.getByLabelText('Signer email'), { target: { value: 'noor@haddadeng.example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(prepare).toHaveBeenCalledWith({ signerName: 'Noor Haddad', signerEmail: 'noor@haddadeng.example', typedCompany: 'Haddad Engineering', keep: false }))
    expect(io.sends[0]).toMatchObject({ signingFor: 'Haddad Engineering', signerName: 'Noor Haddad' })
  })

  it('an address the app already keeps is named before the send, so nobody is added twice', async () => {
    io.known = { contactId: 'k1', name: 'Lena Park', party: 'supply_house' }
    renderWithProviders(<ContractSendWindow {...base} target={{ personName: '', documentName: 'Mutual secrecy agreement' }} docId={null} party={unlisted} preparePartyPaper={async () => 'party-row'} initialEmail="lena@tallgrass.example" initialSignerName="Lena Park" onClose={() => {}} onSent={() => {}} />)
    expect((await screen.findByTestId('contract-send-known-address', undefined, { timeout: 3000 })).textContent).toBe('The app already keeps this address: Lena Park, at a supply house. The paper goes to that record, and nobody is added twice.')
    expect(io.lookedUp).toEqual(['lena@tallgrass.example'])
  })

  it('an address that is someone on the roster is refused: they are picked from the list', async () => {
    io.known = { contactId: 'k2', name: 'Pat Tallman', party: 'person' }
    const prepare = vi.fn(async () => 'party-row')
    renderWithProviders(<ContractSendWindow {...base} target={{ personName: '', documentName: 'Mutual secrecy agreement' }} docId={null} party={unlisted} preparePartyPaper={prepare} initialEmail="pat@crew.example" initialSignerName="Pat Tallman" onClose={() => {}} onSent={() => {}} />)
    expect((await screen.findByTestId('contract-send-known-roster', undefined, { timeout: 3000 })).textContent).toBe('This address is Pat Tallman, who is on the roster. Close this and pick them from the list.')
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    expect((await screen.findByRole('alert')).textContent).toBe('This address is Pat Tallman, who is on the roster. Close this and pick them from the list.')
    expect(prepare).not.toHaveBeenCalled()
    expect(io.sends).toEqual([])
  })

  // The look-up runs 350 ms after the typing rests. A press of Send email that beats it used to send unchecked.
  const unlistedWindow = (prepare: () => Promise<string>, email: string, name: string) => (
    <ContractSendWindow {...base} target={{ personName: '', documentName: 'Mutual secrecy agreement' }} docId={null} party={unlisted} preparePartyPaper={prepare} initialEmail={email} initialSignerName={name} onClose={() => {}} onSent={() => {}} />
  )

  it('a press that beats the look-up waits for it: someone on the roster is refused and nothing is written', async () => {
    io.known = { contactId: 'k2', name: 'Pat Tallman', party: 'person' }
    const prepare = vi.fn(async () => 'party-row')
    renderWithProviders(unlistedWindow(prepare, 'pat@crew.example', 'Pat Tallman'))
    // first paint
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    expect((await screen.findByRole('alert')).textContent).toBe('This address is Pat Tallman, who is on the roster. Close this and pick them from the list.')
    expect(prepare).not.toHaveBeenCalled()
    expect(io.sends).toEqual([])
    // The timer that was running does not ask a second time: the press asked already.
    await new Promise((r) => setTimeout(r, 450))
    expect(io.lookedUp).toEqual(['pat@crew.example'])
  })

  it('a press that beats the look-up names who holds the address and holds once, and the next press sends', async () => {
    io.known = { contactId: 'k1', name: 'Lena Park', party: 'supply_house' }
    const prepare = vi.fn(async () => 'party-row')
    renderWithProviders(unlistedWindow(prepare, 'lena@tallgrass.example', 'Lena Park'))
    // first paint
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The app already keeps this address: Lena Park, at a supply house. The paper goes to that record, and nobody is added twice. Press Send email again to send it to them.',
    )
    expect(prepare).not.toHaveBeenCalled()
    expect(screen.getByTestId('contract-send-known-address')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(prepare).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(io.sends).toHaveLength(1))
    expect(io.lookedUp).toEqual(['lena@tallgrass.example'])
  })

  it('a press that beats the look-up sends when nobody holds the address', async () => {
    const prepare = vi.fn(async () => 'party-row')
    renderWithProviders(unlistedWindow(prepare, 'noor@haddadeng.example', 'Noor Haddad'))
    // first paint
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(io.sends).toHaveLength(1))
    expect(prepare).toHaveBeenCalledTimes(1)
    expect(io.lookedUp).toEqual(['noor@haddadeng.example'])
  })

  it('a look-up that fails sends nothing and says why, and the next press asks again', async () => {
    io.lookUpFails = Object.assign(new Error('permission denied for function contact_for_channel'), { code: '42501' })
    const prepare = vi.fn(async () => 'party-row')
    renderWithProviders(unlistedWindow(prepare, 'noor@haddadeng.example', 'Noor Haddad'))
    // first paint
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/^The app could not check whose address this is, so nothing was sent\./)
    expect(prepare).not.toHaveBeenCalled()
    expect(io.sends).toEqual([])
    io.lookUpFails = null
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(io.sends).toHaveLength(1))
    expect(prepare).toHaveBeenCalledTimes(1)
  })

  it('a party’s paper sent again opens on its signer, writes nothing, and looks no address up', async () => {
    const onSent = vi.fn()
    renderWithProviders(<ContractSendWindow {...base} again target={partyTarget} docId="p1" party={rep} initialEmail="lena@tallgrass.example" initialSignerName="Lena Park" initialSignerTitle="Branch manager" onClose={() => {}} onSent={onSent} />)
    expect(screen.getByTestId('contract-send-again-note').textContent).toBe('Mutual secrecy agreement goes to Lena Park again, with a new signing link. The link sent before stops working.')
    fireEvent.click(screen.getByRole('button', { name: 'Send the email again' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledWith({ docId: 'p1', emailed: true, planKind: null }))
    expect(io.sends[0]).toMatchObject({ documentId: 'p1', signingFor: 'Tallgrass Supply Co.' })
    expect(io.lookedUp).toEqual([])
    expect(io.writes).toEqual([])
  })
})

describe('ContractSendWindow · an email that did not go (punch list #439)', () => {
  const quick = { ...base, docId: null, quickSendPlan: { kind: 'insert' as const, source: { kind: 'book' as const, appliedTemplateDocumentId: 'b1', signingBodyHtml: '<p>Rules</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } } }

  it('stays open and says who was not written to, why, and what to do, with the link to copy', async () => {
    io.notEmailed = 'Invalid `to` field'
    const onSent = vi.fn()
    const onClose = vi.fn()
    renderWithProviders(<ContractSendWindow {...base} onClose={onClose} onSent={onSent} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    const block = await screen.findByTestId('contract-send-not-emailed')
    expect(block.getAttribute('role')).toBe('alert')
    expect(block.textContent).toContain('The email to priya@example.com did not go.')
    expect(block.textContent).toContain('The mail service answered: Invalid `to` field.')
    expect(block.textContent).toContain('Fix the address and press Send email again. Or copy the link and send it yourself.')
    expect((screen.getByLabelText('The signing link') as HTMLInputElement).value).toBe('https://x/contract/accept?t=1')
    // Nothing told the page the paper was sent, and the window did not close.
    expect(onSent).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Send for signature' })).toBeTruthy()
  })

  it('Copy the signing link copies the link that was made, and says so; a closed clipboard says to copy by hand', async () => {
    io.notEmailed = 'Resend 500'
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Copy the signing link' }))
    expect((await screen.findByTestId('contract-send-link-note')).textContent).toBe('Signing link copied. It works for 14 days.')
    expect(writeText).toHaveBeenCalledWith('https://x/contract/accept?t=1')
    // One send was made: copying asks for no new link, so the link in hand still works.
    expect(io.sends).toHaveLength(1)
    writeText.mockRejectedValueOnce(new Error('denied'))
    fireEvent.click(screen.getByRole('button', { name: 'Copy the signing link' }))
    await waitFor(() => expect(screen.getByTestId('contract-send-link-note').textContent).toBe('The link is in the box. Select it and copy it by hand.'))
  })

  it('Show a code to scan keeps who signs, makes the link with nothing emailed, and shows it; closing says the paper went', async () => {
    const onSent = vi.fn()
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={onSent} />)
    fireEvent.change(screen.getByLabelText('Title (optional)'), { target: { value: 'Foreman' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show a code to scan' }))
    const shown = await screen.findByTestId('signing-link-window')
    expect(shown.textContent).toContain('https://x/contract/accept?t=1|d1|Employee handbook|Priya Nair|first|Show the signing link')
    // The window is told the press that shows this code again, so its foot does not say to make a new link (finding 716).
    expect(shown.getAttribute('data-again-label')).toBe('Show the code again')
    // The signer is on the row before the link is asked for, and the link is asked for with no email.
    expect(io.signerWrites).toEqual([{ documentId: 'd1', name: 'Priya Nair', title: 'Foreman', email: 'priya@example.com' }])
    expect(io.sends).toEqual([{ documentId: 'd1', mode: 'link' }])
    expect(onSent).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'fake close' }))
    expect(onSent).toHaveBeenCalledWith({ docId: 'd1', emailed: false, planKind: null })
  })

  it('a code needs no address for someone on file, and a row that refuses the signer still gets its code', async () => {
    io.signerWriteFails = true
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    fireEvent.change(screen.getByLabelText('Signer email'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show a code to scan' }))
    expect(await screen.findByTestId('signing-link-window')).toBeTruthy()
    expect(io.signerWrites).toEqual([{ documentId: 'd1', name: 'Priya Nair', title: '', email: '' }])
    expect(await screen.findByText(/^The code is made\. The paper did not take the signer’s name\./)).toBeTruthy()
    expect(io.sends).toEqual([{ documentId: 'd1', mode: 'link' }])
  })

  it('someone on no list needs an address before a code, and a bad address is refused as at Send email', async () => {
    const prepare = vi.fn(async () => 'p1')
    renderWithProviders(<ContractSendWindow {...base} docId={null} initialEmail="" party={{ name: '', unlisted: true, keepWith: null }} preparePartyPaper={prepare} onClose={() => {}} onSent={() => {}} />)
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: 'Lena Park' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show a code to scan' }))
    expect(await screen.findByText('Type their email first. Their record starts from the address.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Signer email'), { target: { value: 'not an address' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show a code to scan' }))
    await waitFor(() => expect(screen.queryByText('Type their email first. Their record starts from the address.')).toBeNull())
    expect(prepare).not.toHaveBeenCalled()
    expect(io.sends).toEqual([])
    expect(screen.queryByTestId('signing-link-window')).toBeNull()
  })

  it('a link that fails says why and shows no code; a paper that is already out has no code press', async () => {
    io.fail = new Error('This document is already signed')
    const first = renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show a code to scan' }))
    expect(await screen.findByText('This document is already signed')).toBeTruthy()
    expect(screen.queryByTestId('signing-link-window')).toBeNull()
    first.unmount()
    renderWithProviders(<ContractSendWindow {...base} again onClose={() => {}} onSent={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Show a code to scan' })).toBeNull()
  })

  it('the link that was made is drawn as a code too, for someone standing there to scan (punch list #458)', async () => {
    io.notEmailed = 'Resend 500'
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    // No link, no code: nothing is drawn before a send makes one.
    expect(screen.queryByTestId('signing-link-code')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    const block = await screen.findByTestId('contract-send-not-emailed')
    expect(block.textContent).toContain('Or let them scan this code and sign on their own phone.')
    expect(within(block).getByTestId('signing-link-code')).toBeTruthy()
    expect(within(block).getByRole('img', { name: /^Signing code for / })).toBeTruthy()
    // Drawing the code makes no new link.
    expect(io.sends).toHaveLength(1)
  })

  it('a second press sends the same paper again, and a mail that goes closes the window as sent', async () => {
    io.notEmailed = 'Resend 500'
    const onSent = vi.fn()
    renderWithProviders(<ContractSendWindow {...quick} onClose={() => {}} onSent={onSent} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await screen.findByTestId('contract-send-not-emailed')
    expect(io.writes).toHaveLength(1)
    io.notEmailed = null
    fireEvent.change(screen.getByLabelText(/Signer email/), { target: { value: 'priya.nair@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalledWith({ docId: 'new-row', emailed: true, planKind: 'insert' }))
    // The row was written once, and the second send went to the new address on that row.
    expect(io.writes).toHaveLength(1)
    expect(io.sends.map((s) => [s.documentId, s.signerEmail])).toEqual([
      ['new-row', 'priya@example.com'],
      ['new-row', 'priya.nair@example.com'],
    ])
  })

  it('Close hands the paper to the page as made and not emailed, so the list reads again', async () => {
    io.notEmailed = 'Resend 500'
    const onSent = vi.fn()
    const onClose = vi.fn()
    renderWithProviders(<ContractSendWindow {...base} onClose={onClose} onSent={onSent} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await screen.findByTestId('contract-send-not-emailed')
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onSent).toHaveBeenCalledWith({ docId: 'd1', emailed: false, planKind: null })
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('ContractSendWindow · the presses on a phone', () => {
  it('stands Cancel and Send email 44 px tall at a phone width (Send email measured 33.5)', () => {
    stubPhoneWidth(true)
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    expect(screen.getByRole('button', { name: 'Send email' }).style.minHeight).toBe('44px')
    expect(screen.getByRole('button', { name: 'Cancel' }).style.minHeight).toBe('44px')
  })

  it('adds no floor at a desk width', () => {
    stubPhoneWidth(false)
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    expect(screen.getByRole('button', { name: 'Send email' }).style.minHeight).toBe('')
    expect(screen.getByRole('button', { name: 'Cancel' }).style.minHeight).toBe('')
    for (const box of screen.getAllByRole('textbox')) {
      expect(box.style.minHeight).toBe('')
      expect(box.style.fontSize).toBe('')
    }
  })

  it('every box to type in stands 44 px and types at 16 px at a phone width (finding 439: 38 px at 375)', () => {
    stubPhoneWidth(true)
    renderWithProviders(<ContractSendWindow {...base} onClose={() => {}} onSent={() => {}} />)
    const boxes = screen.getAllByRole('textbox')
    expect(boxes.length).toBeGreaterThanOrEqual(4)
    for (const box of boxes) {
      expect(box.style.minHeight).toBe('44px')
      expect(box.style.fontSize).toBe('16px')
    }
  })
})
