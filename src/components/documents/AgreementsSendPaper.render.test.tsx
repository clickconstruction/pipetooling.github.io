// @vitest-environment jsdom
/**
 * Documents → Agreements, Send a paper: the press reads the Contract Book and offers its papers; a paper with nothing
 * to sign names why and is not a press; a picked paper asks who it is with; a picked person on the roster opens the
 * Send window on the plan, with nothing written before; and a sent paper tells the list to read again. The Contract
 * library's Send to… starts it at Who is it with?, and the paper step's own door opens the library.
 *
 * Since punch list #403 the second window also finds a supply house, its reps, a customer and the people on file
 * there, and takes someone on no list. An outside party's paper is written only at Send: its contact is found, a typed
 * signer is kept with the company when the office says so, and the row is filed under the party's stored name.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { OFFLINE_READ_MESSAGE } from '../../lib/offlineRecoveryState'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { AgreementsSendPaper } from './AgreementsSendPaper'

const io = vi.hoisted(() => ({
  reads: 0,
  fail: null as null | Error,
  book: [] as unknown[],
  personDocuments: [] as unknown[],
  rosterNames: [] as string[],
  roster: [] as Array<{ name: string; sub: boolean }>,
  facts: [] as string[],
  /** What a party's send did, in order. */
  party: [] as string[],
  /** The words each written row carried. */
  words: [] as string[],
  customers: [] as Array<{ id: string; name: string }>,
  /** What a customer search throws, when it fails. */
  failSearch: null as unknown,
  /** The contact a picked record already has, when the look before the window finds one. */
  found: null as string | null,
  /** The named people's contacts that point at a picked company: someone put under it by Add to a list. */
  foundNamed: [] as string[],
  /** The app keeps no trade company, or the role reads none. */
  noTrades: false,
  /** Whoever a company's papers name who is not on file there (finding 616). */
  past: [] as Array<{ table: string; businessId: string; name: string; title: string; email: string; signed: boolean }>,
  failPast: false,
}))
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: 'assistant', user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})
vi.mock('../../lib/documents/agreementsSendIo', () => ({
  readAgreementsSendBook: async () => {
    io.reads += 1
    if (io.fail) throw io.fail
    return { book: io.book, personDocuments: io.personDocuments, rosterNames: io.rosterNames, roster: io.roster }
  },
}))
vi.mock('../../lib/documents/paperPartyIo', () => ({
  readPartyPastSigners: async () => {
    if (io.failPast) throw new Error('TypeError: Failed to fetch')
    return io.past
  },
  readPartyShortLists: async () => ({
    customerPeople: [{ id: 'cp1', name: 'Dana Ruiz', email: 'dana@ridgeway.example', customerId: 'c1', customerName: 'Ridgeway Builders' }],
    supplyHouses: [{ id: 'h1', name: 'Tallgrass Supply Co.' }],
    reps: [{ id: 'r1', name: 'Lena Park', label: 'Branch manager', email: 'lena@tallgrass.example', houseId: 'h1', houseName: 'Tallgrass Supply Co.' }],
    // Punch list #439: a trade company with its main contact and a person on file, and one with nobody named.
    tradeCompanies: io.noTrades
      ? []
      : [
          { id: 't1', name: 'Juniper Trenching', contactName: 'Odell Brandt', email: 'odell@juniper.example' },
          { id: 't2', name: 'Alder Fire Sprinkler', contactName: '', email: '' },
        ],
    tradePeople: io.noTrades ? [] : [{ id: 'tp1', name: 'Mira Castellan', role: 'Estimator', email: 'mira@juniper.example', companyId: 't1' }],
  }),
  searchPartyCustomers: async () => {
    if (io.failSearch) throw io.failSearch
    return io.customers
  },
  findPartyContacts: async () => [...(io.found ? [io.found] : []), ...io.foundNamed],
  readCopiesOut: async (ids: string[]) => ids.map((docId) => ({ docId, signerName: 'Lena Park', signerTitle: 'Branch manager', signerEmail: 'lena@tallgrass.example', sentAt: '2026-11-01T18:00:00Z' })),
  readPartyContact: async (record: { table: string; id: string }) => {
    io.party.push(`contact ${record.table}:${record.id}`)
    return '3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d'
  },
  makeContactForAddress: async (email: string, name: string) => {
    io.party.push(`made ${email} as ${name}`)
    return '9a1b2c3d-0a4d-4e8b-9c6f-1d2e3a4b5c6d'
  },
  keepSignerWithBusiness: async (business: { table: string; id: string }, signer: { name: string; email: string }) => {
    io.party.push(`kept ${signer.name} with ${business.table}:${business.id}`)
    return business.table === 'gc_companies' ? { table: 'gc_company_people', id: 'tp-new' } : { table: 'customer_contact_persons', id: 'cp-new' }
  },
}))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  readPersonSendFactsByName: async (personName: string, documentName: string) => {
    io.facts.push(`${personName}|${documentName}`)
    return { target: { personName, documentName }, initialEmail: 'bryce@example.com', personId: null, sender: null }
  },
  readSenderFacts: async () => ({ name: 'Grace Hale', email: 'grace@example.com' }),
  materializeQuickSendRow: async (pending: { personName: string; documentName: string; plan: { kind: string; source?: { signingBodyHtml: string | null } }; party?: { contactId: string; name: string } }) => {
    io.words.push(pending.plan.source?.signingBodyHtml ?? '-')
    io.party.push(`wrote ${pending.plan.kind} ${pending.personName} · ${pending.documentName} · ${pending.party?.name}`)
    return 'party-row'
  },
}))
// The Send window is its own file's to test: here it says what it was opened on, and its button says it sent.
vi.mock('../contracts/ContractSendWindow', () => ({
  ContractSendWindow: (p: {
    again?: boolean
    docId: string | null
    quickSendPlan?: { kind: string; docId?: string; source?: { signingBodyHtml: string | null } } | null
    wordsSlot?: ReactNode
    wordingAsk?: unknown
    target: { personName: string; documentName: string } | null
    initialEmail: string
    initialSignerName?: string
    initialSignerTitle?: string
    party?: { name: string; unlisted: boolean; keepWith: string | null } | null
    preparePartyPaper?: (input: { signerName: string; signerEmail: string; typedCompany: string; keep: boolean }) => Promise<string>
    onSent: (s: { docId: string; emailed: boolean; planKind: string | null }) => void
  }) => (
    <div data-testid="send-window">
      {`${p.again ? 'again' : 'first'}|${p.docId}|${p.quickSendPlan?.kind}|${p.target?.personName}|${p.target?.documentName}`}
      {p.party ? <span data-testid="send-window-party">{`${p.party.name || 'nobody'}|${p.party.unlisted ? 'unlisted' : 'listed'}|keep ${p.party.keepWith ?? 'nobody'}|${p.initialSignerName}|${p.initialSignerTitle}|${p.initialEmail}`}</span> : null}
      <button type="button" onClick={() => p.onSent({ docId: 'new', emailed: true, planKind: p.quickSendPlan?.kind ?? null })}>
        fake send
      </button>
      {/* Change 6: the window draws the caller's block, and its plan carries the words that go. */}
      {p.wordsSlot ? <div data-testid="send-window-words-slot">{p.wordsSlot}</div> : null}
      <span data-testid="send-window-plan-words" hidden>{`${p.quickSendPlan?.kind}|${p.quickSendPlan?.docId ?? '-'}|${p.quickSendPlan?.source?.signingBodyHtml ?? '-'}|ask ${p.wordingAsk ? 'yes' : 'no'}`}</span>
      {p.preparePartyPaper ? (
        <button
          type="button"
          onClick={() =>
            void p.preparePartyPaper!({ signerName: p.initialSignerName || 'Wren Castillo', signerEmail: p.initialEmail || 'wren@example.com', typedCompany: p.party?.unlisted ? 'Haddad Engineering' : '', keep: p.party?.keepWith != null }).then(
              (docId) => {
                io.party.push(`sends ${docId}`)
                p.onSent({ docId, emailed: true, planKind: null })
              },
              // The real window draws the reason in red beside its button.
              (e: unknown) => io.party.push(`refused ${e instanceof Error ? e.message : String(e)}`),
            )
          }
        >
          fake party send
        </button>
      ) : null}
    </div>
  ),
}))

/** Every name here is made up. */
const bookRow = (over: Record<string, unknown>) => ({
  id: 'b1',
  document_name: 'Subcontractor Handbook',
  book_body_html: '<p>Rules</p>',
  book_body_format: 'html',
  canonical_document_url: null,
  form_template_id: null,
  book_version_date: null,
  updated_at: '2026-10-01T00:00:00Z',
  audience: 'sub',
  flow_kind: null,
  ...over,
})
const sentCopy = { id: 'd9', person_name: 'Priya Nair', document_name: 'Subcontractor Handbook', status: 'sent', lineage_version: 1, sent_at: '2026-11-01T00:00:00Z', signer_last_viewed_at: null, signed_at: null, url: null, signing_body_html: '<p>Rules</p>', signing_body_format: 'html', canonical_document_url: null }

beforeEach(() => {
  io.reads = 0
  io.fail = null
  io.book = [bookRow({}), bookRow({ id: 'b2', document_name: 'Empty shell', book_body_html: '' }), bookRow({ id: 'b3', document_name: 'W-9', book_body_html: null, form_template_id: 'f1' })]
  io.personDocuments = [sentCopy]
  io.rosterNames = ['Bryce Tolland', 'Priya Nair']
  io.roster = [
    { name: 'Bryce Tolland', sub: true },
    { name: 'Priya Nair', sub: false },
  ]
  io.facts = []
  io.party = []
  io.words = []
  io.customers = []
  io.failSearch = null
  io.found = null
  io.foundNamed = []
  io.noTrades = false
  io.past = []
  io.failPast = false
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('AgreementsSendPaper', () => {
  it('reads the Book on the press and offers its papers; one with no words names why and is not a press', async () => {
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    expect(io.reads).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    const dialog = await screen.findByRole('dialog', { name: 'Send a paper' })
    expect(io.reads).toBe(1)
    expect(Array.from(dialog.querySelectorAll('button')).map((b) => b.textContent)).toEqual(['×', 'Subcontractor HandbookFrom the Contract library', 'W-9A form from the Contract library', 'Contract library'])
    expect(screen.getByTestId('send-paper-no-words').textContent).toBe('Empty shellNo words yet. Write it in the Contract library first.')
    // Finding 522: the lead names the window as its press does, and nothing here says Contract Book.
    expect(dialog.textContent).toContain('Pick a paper from the Contract library. You pick who it is with next.')
    expect(dialog.textContent).not.toContain('Contract Book')
    // Finding 509: a press on a row leaves the cursor in the find box, so a phone's keyboard stays up and the first tap picks.
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: /^Subcontractor Handbook/ }))).toBe(false)
    expect(fireEvent.mouseDown(screen.getByLabelText('Find a paper'))).toBe(true)
    fireEvent.change(screen.getByLabelText('Find a paper'), { target: { value: 'zebra' } })
    expect(await screen.findByText('No papers match ‘zebra’.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.getByRole('button', { name: /^W-9/ })).toBeTruthy()
  })

  it('a paper, then a person with no copy yet: the Send window opens on a plan that writes only at Send', async () => {
    const onSent = vi.fn()
    renderWithProviders(<AgreementsSendPaper onSent={onSent} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Subcontractor Handbook/ }))
    // Who is it with? lists the roster with nothing typed, and Someone not in any list last.
    const picker = await screen.findByRole('dialog', { name: 'Send Subcontractor Handbook: who is it with?' })
    await waitFor(() => expect(Array.from(picker.querySelectorAll('[data-testid="paper-party-row"]')).map((b) => b.textContent)).toEqual(['Bryce TollandSigns for themselvesSub', 'Priya NairSigns for themselvesStaff', 'Someone not in any listType their name and email next.Not on a list']))
    fireEvent.click(screen.getByRole('button', { name: /^Bryce Tolland/ }))
    expect((await screen.findByTestId('send-window')).textContent).toContain('first|null|insert|Bryce Tolland|Subcontractor Handbook')
    expect(io.facts).toEqual(['Bryce Tolland|Subcontractor Handbook'])
    fireEvent.click(screen.getByRole('button', { name: 'fake send' }))
    await waitFor(() => expect(screen.queryByTestId('send-window')).toBeNull())
    expect(onSent).toHaveBeenCalledTimes(1)
  })

  it('a person who already has it out is sent the same copy again', async () => {
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Subcontractor Handbook/ }))
    fireEvent.click(await screen.findByRole('button', { name: /^Priya Nair/ }))
    expect((await screen.findByTestId('send-window')).textContent).toContain('again|d9|reuse|Priya Nair|Subcontractor Handbook')
  })

  it('says why when the Book does not read, and opens nothing', async () => {
    io.fail = new Error('permission denied for table contract_template_documents')
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    expect(await screen.findByText('permission denied for table contract_template_documents')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Send a paper' })).toBeNull()
  })

  it('with no paper in the Book names the Contract library, and the press opens it', async () => {
    io.book = []
    const onOpenLibrary = vi.fn()
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={onOpenLibrary} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    const dialog = await screen.findByRole('dialog', { name: 'Send a paper' })
    expect(dialog.textContent).toContain('No papers to send yet. Contract library is where a paper is written.')
    // Finding 522: one window, one name for where the papers are kept.
    expect(dialog.textContent).not.toContain('Contract Book')
    fireEvent.click(screen.getByRole('button', { name: 'Contract library' }))
    expect(onOpenLibrary).toHaveBeenCalledTimes(1)
    // The paper step steps aside for the library.
    expect(screen.queryByRole('dialog', { name: 'Send a paper' })).toBeNull()
  })

  it('a paper built from settings is not a press: its row says it goes from a job, and where its words are kept as a paper', async () => {
    io.book = [bookRow({}), bookRow({ id: 'b7', document_name: 'Site Secrecy Agreement (sample)', book_body_html: null, settings_def: { settings: [] } })]
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    const dialog = await screen.findByRole('dialog', { name: 'Send a paper' })
    const row = screen.getByTestId('send-paper-built')
    expect(row.textContent).toBe('Site Secrecy Agreement (sample)Built from settings, so it goes from a job. To send it to a company, keep its words as a paper first.Open Contracts and clauses')
    expect((screen.getByRole('link', { name: 'Open Contracts and clauses' }) as HTMLAnchorElement).getAttribute('href')).toBe('/settings?tab=settings-clauses')
    // No press picks it: the only presses are the ×, the paper with words and the library's door.
    expect(Array.from(dialog.querySelectorAll('button')).map((b) => b.textContent)).toEqual(['×', 'Subcontractor HandbookFrom the Contract library', 'Contract library'])
  })

  it('a built paper another door named opens nothing, and says why', async () => {
    io.book = [bookRow({ id: 'b7', document_name: 'Site Secrecy Agreement (sample)', book_body_html: '<p>An older body.</p>', settings_def: { settings: [] } })]
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} startOn={{ documentName: 'Site Secrecy Agreement (sample)' }} />)
    expect(await screen.findByText('Site Secrecy Agreement (sample) is built from settings, so it goes from a job. Keep its words as a paper first, then send that.')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a paper with nothing to sign is refused before a contact is made or a person is kept', async () => {
    io.personDocuments = []
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} startOn={{ documentName: 'Empty shell' }} />)
    await screen.findByRole('dialog', { name: 'Send Empty shell: who is it with?' })
    fireEvent.click(await screen.findByRole('button', { name: /^Someone not in any list/ }))
    await screen.findByTestId('send-window-party')
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() => expect(io.party).toEqual(['refused No signable content found for “Empty shell” — add contract text to its Contract Book entry first.']))
  })

  it('a paper another door named starts at the person, on a fresh read', async () => {
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} startOn={{ documentName: 'W-9' }} />)
    expect(await screen.findByRole('dialog', { name: 'Send W-9: who is it with?' })).toBeTruthy()
    expect(io.reads).toBe(1)
    expect(screen.queryByRole('dialog', { name: 'Send a paper' })).toBeNull()
  })

  it('someone who signed the paper is not offered a second copy', async () => {
    io.personDocuments = [{ ...sentCopy, status: 'signed', signed_at: '2026-11-02' }]
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} startOn={{ documentName: 'Subcontractor Handbook' }} />)
    const picker = await screen.findByRole('dialog', { name: 'Send Subcontractor Handbook: who is it with?' })
    await waitFor(() => expect(picker.querySelectorAll('[data-testid="paper-party-row"]').length).toBe(2))
    expect(screen.queryByRole('button', { name: /^Priya Nair/ })).toBeNull()
  })

  /** Open the second window on the handbook and press a chip. */
  const openPicker = async (chip?: string) => {
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} startOn={{ documentName: 'Subcontractor Handbook' }} />)
    await screen.findByRole('dialog', { name: 'Send Subcontractor Handbook: who is it with?' })
    if (chip) fireEvent.click(screen.getByRole('button', { name: chip }))
  }

  it('a rep is picked: the supply house is the party, the rep signs, and nothing is written until Send', async () => {
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Lena Park/ }))
    expect((await screen.findByTestId('send-window-party')).textContent).toBe('Tallgrass Supply Co.|listed|keep nobody|Lena Park|Branch manager|lena@tallgrass.example')
    expect(io.party).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() => expect(io.party).toEqual(['contact supply_house_contacts:r1', 'wrote insert party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d · Subcontractor Handbook · Tallgrass Supply Co.', 'sends party-row']))
  })

  it('a company with nobody picked: the typed signer is kept with it, then its contact is found', async () => {
    io.customers = [{ id: 'c2', name: 'Tallgrass Homes' }]
    await openPicker()
    fireEvent.change(screen.getByLabelText('Find a person or a company'), { target: { value: 'tallgrass homes' } })
    fireEvent.click(await screen.findByRole('button', { name: /^Tallgrass Homes/ }, { timeout: 3000 }))
    expect((await screen.findByTestId('send-window-party')).textContent).toBe('Tallgrass Homes|listed|keep Tallgrass Homes|||')
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() =>
      expect(io.party).toEqual([
        'kept Wren Castillo with customers:c2',
        'contact customer_contact_persons:cp-new',
        'wrote insert party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d · Subcontractor Handbook · Tallgrass Homes',
        'sends party-row',
      ]),
    )
  })

  it('a person on file at a trade company is picked: the company is the party and they sign (punch list #439)', async () => {
    await openPicker('Trade companies')
    fireEvent.click(await screen.findByRole('button', { name: /^Mira Castellan/ }))
    expect((await screen.findByTestId('send-window-party')).textContent).toBe('Juniper Trenching|listed|keep nobody|Mira Castellan|Estimator|mira@juniper.example')
    expect(io.party).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() => expect(io.party).toEqual(['contact gc_company_people:tp1', 'wrote insert party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d · Subcontractor Handbook · Juniper Trenching', 'sends party-row']))
  })

  it('a trade company’s main contact signs on the company’s own record, with no title and nobody kept', async () => {
    await openPicker()
    fireEvent.change(screen.getByLabelText('Find a person or a company'), { target: { value: 'juniper' } })
    fireEvent.click(await screen.findByRole('button', { name: /^Odell Brandt/ }))
    expect((await screen.findByTestId('send-window-party')).textContent).toBe('Juniper Trenching|listed|keep nobody|Odell Brandt||odell@juniper.example')
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() => expect(io.party).toEqual(['contact gc_companies:t1', 'wrote insert party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d · Subcontractor Handbook · Juniper Trenching', 'sends party-row']))
  })

  it('a trade company with nobody picked: the typed signer is kept there, then their contact is found', async () => {
    await openPicker('Trade companies')
    fireEvent.click(await screen.findByRole('button', { name: /^Alder Fire Sprinkler/ }))
    expect((await screen.findByTestId('send-window-party')).textContent).toBe('Alder Fire Sprinkler|listed|keep Alder Fire Sprinkler|||')
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() =>
      expect(io.party).toEqual([
        'kept Wren Castillo with gc_companies:t2',
        'contact gc_company_people:tp-new',
        'wrote insert party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d · Subcontractor Handbook · Alder Fire Sprinkler',
        'sends party-row',
      ]),
    )
  })

  it('a trade company that already has the paper out is asked about, as a supply house is', async () => {
    io.found = '3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d'
    io.personDocuments = [{ ...sentCopy, id: 'd7', person_name: 'party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d' }]
    await openPicker('Trade companies')
    fireEvent.click(await screen.findByRole('button', { name: /^Juniper Trenching/ }))
    expect(await screen.findByRole('dialog', { name: /already/i })).toBeTruthy()
    expect(io.party).toEqual([])
  })

  it('with no trade company on file the chip says where one is added, and the last row still takes someone typed', async () => {
    io.noTrades = true
    await openPicker('Trade companies')
    await waitFor(() => expect(screen.getByTestId('paper-party-hint').textContent).toBe('The app keeps no trade company yet. One is added on Trade partners.'))
    expect(screen.getAllByTestId('paper-party-row').map((r) => r.textContent)).toEqual(['Someone not in any listType their name and email next.Not on a list'])
  })

  it('a company with nobody on file offers who signed its papers before, and the tick keeps them (finding 616)', async () => {
    io.past = [
      { table: 'gc_companies', businessId: 't2', name: 'Noor Haddad', title: 'Owner', email: 'noor@alder.example', signed: true },
      { table: 'gc_companies', businessId: 't2', name: 'Sam Placeholder', title: '', email: 'sam@alder.example', signed: false },
    ]
    await openPicker('Trade companies')
    const noor = await screen.findByRole('button', { name: /^Noor Haddad/ })
    expect(noor.textContent).toBe('Noor HaddadSigned before · Owner · Alder Fire SprinklerTrade company')
    expect(screen.getByRole('button', { name: /^Sam Placeholder/ }).textContent).toBe('Sam PlaceholderSent before · Alder Fire SprinklerTrade company')
    // The company's own row no longer says nobody is on file.
    expect(screen.getByRole('button', { name: /^Alder Fire Sprinkler/ }).textContent).toContain('Someone not listed. You name the signer next.')
    fireEvent.click(noor)
    // Their name, title and address are filled in, and the tick to keep them with the company is offered.
    expect((await screen.findByTestId('send-window-party')).textContent).toBe('Alder Fire Sprinkler|listed|keep Alder Fire Sprinkler|Noor Haddad|Owner|noor@alder.example')
    expect(io.party).toEqual([])
    // Send email with the tick on keeps them at the company, then files the paper under their own record there.
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() =>
      expect(io.party).toEqual([
        'kept Noor Haddad with gc_companies:t2',
        'contact gc_company_people:tp-new',
        'wrote insert party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d · Subcontractor Handbook · Alder Fire Sprinkler',
        'sends party-row',
      ]),
    )
  })

  it('a read of past signers that fails offers nobody, and the list still draws', async () => {
    io.failPast = true
    await openPicker('Trade companies')
    expect((await screen.findByRole('button', { name: /^Alder Fire Sprinkler/ })).textContent).toContain('No one on file. You name the signer next.')
  })

  it('a customer search that fails says so, keeps the other rows, and reads again on Retry', async () => {
    io.failSearch = new Error('TypeError: Failed to fetch')
    io.customers = [{ id: 'c2', name: 'Tallgrass Homes' }]
    await openPicker()
    fireEvent.change(screen.getByLabelText('Find a person or a company'), { target: { value: 'tallgrass' } })
    const retry = await screen.findByRole('button', { name: 'Retry' }, { timeout: 3000 })
    expect(screen.getByText(OFFLINE_READ_MESSAGE)).toBeTruthy()
    // The supply house and the last row still list under the failure.
    expect(screen.getByRole('button', { name: /^Tallgrass Supply Co\./ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Someone not in any list/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Tallgrass Homes/ })).toBeNull()
    io.failSearch = null
    fireEvent.click(retry)
    expect(await screen.findByRole('button', { name: /^Tallgrass Homes/ }, { timeout: 3000 })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('a customer search that is refused says why, and a new keystroke clears it', async () => {
    io.failSearch = { code: '42501', message: 'permission denied for table customers' }
    await openPicker()
    const find = screen.getByLabelText('Find a person or a company')
    fireEvent.change(find, { target: { value: 'tallgrass' } })
    const said = await screen.findByText(/^The customers did not read/, undefined, { timeout: 3000 })
    expect(said.textContent).not.toBe('The customers did not read.')
    expect(screen.getByRole('button', { name: /^Someone not in any list/ })).toBeTruthy()
    io.failSearch = null
    fireEvent.change(find, { target: { value: 'tallgrass h' } })
    expect(screen.queryByText(/^The customers did not read/)).toBeNull()
  })

  it('someone on no list: their contact is made from the address, and the paper keeps the company typed', async () => {
    await openPicker()
    fireEvent.click(await screen.findByRole('button', { name: /^Someone not in any list/ }))
    expect((await screen.findByTestId('send-window-party')).textContent).toBe('nobody|unlisted|keep nobody|||')
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() => expect(io.party).toEqual(['made wren@example.com as Wren Castillo', 'wrote insert party:9a1b2c3d-0a4d-4e8b-9c6f-1d2e3a4b5c6d · Subcontractor Handbook · Haddad Engineering', 'sends party-row']))
  })

  it('a party that already has the paper out is sent the same copy again, and no second row is written', async () => {
    io.personDocuments = [{ ...sentCopy, id: 'p-out', person_name: 'party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d' }]
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Lena Park/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'fake party send' }))
    await waitFor(() => expect(io.party).toEqual(['contact supply_house_contacts:r1', 'sends p-out']))
  })

  // The owner's third decision of 2026-11-22: a second signer at the same company.
  const outAtTallgrass = () => {
    io.found = '3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d'
    io.personDocuments = [{ ...sentCopy, id: 'p-out', person_name: 'party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d' }]
  }

  it('a company that already has the paper out: the window says who has it and offers both ways, with nothing written', async () => {
    outAtTallgrass()
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Tallgrass Supply Co\./ }))
    const dialog = await screen.findByRole('dialog', { name: 'Subcontractor Handbook is already out' })
    expect(dialog.textContent).toContain('Tallgrass Supply Co. has one copy waiting on a signature.')
    expect(screen.getByTestId('party-copy-out').textContent).toBe('Lena Park already has this paper out, sent Nov 1.')
    expect(screen.getByRole('button', { name: /^Send it to Lena Park again/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Send a second copy to someone else/ })).toBeTruthy()
    expect(screen.queryByTestId('send-window')).toBeNull()
    expect(io.party).toEqual([])
  })

  // The walks of 2026-11-24: both waiting papers of a customer sat on a named person's contact, which points at the
  // customer and carries their name (Add to a list). The look read the customer's own contact alone, and asked nothing.
  it('a company whose copy is out with a person named under it is asked about too, though its own contact holds nothing', async () => {
    io.found = '3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d'
    io.foundNamed = ['7c4d2e1f-0a4d-4e8b-9c6f-1d2e3a4b5c6d']
    io.personDocuments = [{ ...sentCopy, id: 'p-named', person_name: 'party:7c4d2e1f-0a4d-4e8b-9c6f-1d2e3a4b5c6d' }]
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Tallgrass Supply Co\./ }))
    const dialog = await screen.findByRole('dialog', { name: 'Subcontractor Handbook is already out' })
    expect(dialog.textContent).toContain('Tallgrass Supply Co. has one copy waiting on a signature.')
    // Send again goes to the copy that is out, on the named person's contact: no second row.
    fireEvent.click(screen.getByRole('button', { name: /^Send it to Lena Park again/ }))
    expect((await screen.findByTestId('send-window')).textContent).toContain('again|p-named|')
    expect(io.party).toEqual([])
  })

  it('a company with a named person and no copy out opens the Send window as before', async () => {
    io.foundNamed = ['7c4d2e1f-0a4d-4e8b-9c6f-1d2e3a4b5c6d']
    io.personDocuments = [{ ...sentCopy, id: 'p-signed', status: 'signed', person_name: 'party:7c4d2e1f-0a4d-4e8b-9c6f-1d2e3a4b5c6d' }]
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Tallgrass Supply Co\./ }))
    expect(await screen.findByTestId('send-window-party')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Subcontractor Handbook is already out' })).toBeNull()
  })

  it('Escape closes each window the press draws, with nothing written', async () => {
    // The window that says a paper is already out.
    outAtTallgrass()
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Tallgrass Supply Co\./ }))
    await screen.findByRole('dialog', { name: 'Subcontractor Handbook is already out' })
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    // The paper list, then Who is it with?.
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    await screen.findByRole('dialog', { name: 'Send a paper' })
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Subcontractor Handbook/ }))
    await screen.findByRole('dialog', { name: 'Send Subcontractor Handbook: who is it with?' })
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(io.party).toEqual([])
  })

  it('Escape leaves the Send window alone: it holds what someone typed', async () => {
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Tallgrass Supply Co\./ }))
    await screen.findByTestId('send-window-party')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('send-window-party')).toBeTruthy()
  })

  it('Send it to them again opens the copy that is out, on the person who has it', async () => {
    outAtTallgrass()
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Tallgrass Supply Co\./ }))
    fireEvent.click(await screen.findByRole('button', { name: /^Send it to Lena Park again/ }))
    expect((await screen.findByTestId('send-window')).textContent).toContain('again|p-out|undefined|Lena Park|Subcontractor Handbook')
    expect(screen.getByTestId('send-window-party').textContent).toBe('Tallgrass Supply Co.|listed|keep Tallgrass Supply Co.|Lena Park|Branch manager|lena@tallgrass.example')
    // The copy is written already: Send email writes no row.
    expect(screen.queryByRole('button', { name: 'fake party send' })).toBeNull()
    expect(io.party).toEqual([])
  })

  it('a second copy is a row of its own, and the copy that is out is left alone', async () => {
    outAtTallgrass()
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Tallgrass Supply Co\./ }))
    fireEvent.click(await screen.findByRole('button', { name: /^Send a second copy to someone else/ }))
    expect((await screen.findByTestId('send-window')).textContent).toContain('first|null|')
    expect(screen.getByTestId('send-window-party').textContent).toBe('Tallgrass Supply Co.|listed|keep Tallgrass Supply Co.|||')
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() => expect(io.party[io.party.length - 1]).toBe('sends party-row'))
    // The mock's contact is the one that holds the copy that is out: a first send would have reused it.
    expect(io.party.filter((line) => line.startsWith('wrote'))).toEqual(['wrote insert party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d · Subcontractor Handbook · Tallgrass Supply Co.'])
    expect(io.party).not.toContain('sends p-out')
  })

  it('a person picked who has it out already is offered the same two ways, and a second copy is the company’s', async () => {
    outAtTallgrass()
    await openPicker('Supply houses')
    fireEvent.click(await screen.findByRole('button', { name: /^Lena Park/ }))
    await screen.findByRole('dialog', { name: 'Subcontractor Handbook is already out' })
    fireEvent.click(screen.getByRole('button', { name: /^Send a second copy to someone else/ }))
    // The boxes open empty: the person picked is the one who has it.
    expect((await screen.findByTestId('send-window-party')).textContent).toBe('Tallgrass Supply Co.|listed|keep Tallgrass Supply Co.|||')
  })
})

describe('AgreementsSendPaper · the presses on a phone', () => {
  const openPicker = async () => {
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Subcontractor Handbook/ }))
    return screen.findByRole('dialog', { name: 'Send Subcontractor Handbook: who is it with?' })
  }

  it('stands Send a paper, the picker’s × and its chips 44 px at a phone width (the × measured 21 by 22, a chip 26)', async () => {
    stubPhoneWidth(true)
    const picker = await openPicker()
    expect(screen.getByRole('button', { name: 'Send a paper' }).style.minHeight).toBe('44px')
    const close = picker.querySelector<HTMLButtonElement>('button[aria-label="Close"]')
    expect(close?.style.minHeight).toBe('44px')
    expect(close?.style.minWidth).toBe('44px')
    // The margins give back what the × grew by, so the title row does not move.
    expect(close?.style.marginTop).toBe('-11px')
    expect(close?.style.marginRight).toBe('-11.5px')
    const chips = Array.from(picker.querySelectorAll<HTMLButtonElement>('[role="group"] button'))
    expect(chips.map((c) => c.textContent)).toEqual(['All', 'Team', 'Subs', 'Customers', 'Supply houses', 'Trade companies'])
    for (const c of chips) expect(`${c.textContent}: ${c.style.minHeight}`).toMatch(/: 44px$/)
  })

  it('the Contract library link under the papers stands 44 px on a phone, and as its words at a desk (finding 775: 15 px)', async () => {
    const link = async () => {
      renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
      fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
      const dialog = await screen.findByRole('dialog', { name: 'Send a paper' })
      return within(dialog).getByRole('button', { name: 'Contract library' })
    }
    const desk = await link()
    expect(desk.style.minHeight).toBe('')
    cleanup()
    stubPhoneWidth(true)
    const phone = await link()
    expect(phone.style.minHeight).toBe('44px')
    expect(phone.style.display).toBe('inline-flex')
  })

  it('Who is it with? opens with the cursor in its find box at a desk, and out of it on a phone, so the keyboard stays down (finding 637)', async () => {
    const desk = await openPicker()
    expect(document.activeElement).toBe(within(desk).getByLabelText('Find a person or a company'))
    cleanup()
    stubPhoneWidth(true)
    const phone = await openPicker()
    const box = within(phone).getByLabelText('Find a person or a company')
    expect(document.activeElement).not.toBe(box)
    // A tap in the box still takes the cursor, and the list is what it was.
    box.focus()
    expect(document.activeElement).toBe(box)
    expect(within(phone).getAllByTestId('paper-party-row').length).toBeGreaterThan(0)
  })

  it('the first window’s × too: Send a paper’s own stands a thumb’s square on a phone, and as it was at a desk (finding 434)', async () => {
    stubPhoneWidth(true)
    const phone = renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    const close = (await screen.findByRole('dialog', { name: 'Send a paper' })).querySelector<HTMLButtonElement>('button[aria-label="Close"]')
    expect(close?.style.minHeight).toBe('44px')
    expect(close?.style.minWidth).toBe('44px')
    // The margins give back what the × grew by, so the title beside it does not move.
    expect(close?.style.marginTop).toBe('-11px')
    expect(close?.style.marginRight).toBe('-11.5px')
    phone.unmount()

    stubPhoneWidth(false)
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    const atDesk = (await screen.findByRole('dialog', { name: 'Send a paper' })).querySelector<HTMLButtonElement>('button[aria-label="Close"]')
    expect(atDesk?.style.minHeight).toBe('')
    expect(atDesk?.style.marginTop).toBe('')
  })

  it('both find boxes stand 44 px and type at 16 px at a phone width, and are as they were at a desk (finding 439: 37 px at 375)', async () => {
    stubPhoneWidth(true)
    const phone = renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    const paperBox = await screen.findByRole('searchbox', { name: 'Find a paper' })
    expect(paperBox.style.minHeight).toBe('44px')
    expect(paperBox.style.fontSize).toBe('16px')
    fireEvent.click(await screen.findByRole('button', { name: /^Subcontractor Handbook/ }))
    const partyBox = await screen.findByRole('searchbox', { name: 'Find a person or a company' })
    expect(partyBox.style.minHeight).toBe('44px')
    expect(partyBox.style.fontSize).toBe('16px')
    phone.unmount()

    stubPhoneWidth(false)
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    const atDesk = await screen.findByRole('searchbox', { name: 'Find a paper' })
    expect(atDesk.style.minHeight).toBe('')
    expect(atDesk.style.fontSize).toBe('0.875rem')
  })

  it('adds no floor at a desk width', async () => {
    stubPhoneWidth(false)
    const picker = await openPicker()
    expect(screen.getByRole('button', { name: 'Send a paper' }).style.minHeight).toBe('')
    const close = picker.querySelector<HTMLButtonElement>('button[aria-label="Close"]')
    expect(close?.style.minHeight).toBe('')
    expect(close?.style.marginTop).toBe('')
    for (const c of Array.from(picker.querySelectorAll<HTMLButtonElement>('[role="group"] button'))) expect(c.style.minHeight).toBe('')
  })
})

describe('Change the words for this send only (the contract editor’s change 6)', () => {
  const planWords = () => screen.getByTestId('send-window-plan-words').textContent
  async function toPerson(name: RegExp) {
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Subcontractor Handbook/ }))
    fireEvent.click(await screen.findByRole('button', { name }))
    await screen.findByTestId('send-window')
  }
  const keepWords = (words: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Change the words for this send only' }))
    fireEvent.change(screen.getByLabelText('The words for this send'), { target: { value: words } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep these words' }))
  }

  it('a new send of a library paper: the kept words ride the plan, and putting the library’s back takes them off', async () => {
    await toPerson(/^Bryce Tolland/)
    expect(planWords()).toBe('insert|-|<p>Rules</p>|ask no')
    keepWords('<p>Rules for Bryce alone</p>')
    expect(planWords()).toBe('insert|-|<p>Rules for Bryce alone</p>|ask no')
    expect(screen.getByText('This copy goes with words changed for this send.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Put the library’s words back' }))
    expect(planWords()).toBe('insert|-|<p>Rules</p>|ask no')
  })

  it('is not offered for a copy that is already out, which is not rewritten here', async () => {
    await toPerson(/^Priya Nair/)
    expect(screen.queryByTestId('send-window-words-slot')).toBeNull()
    expect(planWords()).toContain('reuse|d9|')
  })

  it('is not offered for a form', async () => {
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    fireEvent.click(await screen.findByRole('button', { name: /^W-9/ }))
    fireEvent.click(await screen.findByRole('button', { name: /^Bryce Tolland/ }))
    await screen.findByTestId('send-window')
    expect(screen.queryByTestId('send-window-words-slot')).toBeNull()
  })

  it('a company’s paper: the row is written at Send with the kept words', async () => {
    renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send a paper' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Subcontractor Handbook/ }))
    await screen.findByRole('dialog', { name: 'Send Subcontractor Handbook: who is it with?' })
    fireEvent.click(await screen.findByRole('button', { name: /^Someone not in any list/ }))
    await screen.findByTestId('send-window-party')
    keepWords('<p>Rules for this company alone</p>')
    fireEvent.click(screen.getByRole('button', { name: 'fake party send' }))
    await waitFor(() => expect(io.words).toEqual(['<p>Rules for this company alone</p>']))
    expect(io.party.some((l) => l.startsWith('wrote insert '))).toBe(true)
  })
})

