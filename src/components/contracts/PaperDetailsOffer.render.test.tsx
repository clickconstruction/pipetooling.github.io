// @vitest-environment jsdom
/**
 * Their details and our records (punch list #452): the card on a signed form's record. It draws for the office's roles
 * when the form asked the signer about themselves, adds what is new in one press, holds a line that differs until
 * someone picks, names a write that did not take with its reason, and reads the record again after the press.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { emptyFormSchema, type FormSchema } from '../../lib/forms/formSchema'
import { placeKind } from '../../lib/forms/formKinds'
import type { OfferParty, OfferWrite } from '../../lib/forms/formOffer'

const io = vi.hoisted(() => ({
  role: 'assistant' as string | null,
  party: null as unknown,
  reads: 0,
  writes: [] as unknown[][],
  refuse: null as null | string,
  readFails: false,
  /** The paper's own contact, for someone on no list. Null is a paper that is no party's. */
  paper: null as null | { contactId: string; signerName: string; signerEmail: string },
  candidates: [] as unknown[],
  looks: [] as unknown[],
  ties: [] as unknown[][],
  tieFails: null as null | string,
  lookFails: false,
}))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: io.role, readOnly: false, user: { id: 'u1' } }) }))
vi.mock('../../lib/forms/formOfferIo', () => ({
  readOfferParty: async () => {
    io.reads++
    if (io.readFails) throw new Error('The record refused the read.')
    return io.party
  },
  writeOffer: async (writes: OfferWrite[]) => {
    io.writes.push(writes)
    return writes.map((w) => (io.refuse === w.column ? { write: w, ok: false, why: 'Your role may not change that record.' } : { write: w, ok: true }))
  },
}))

vi.mock('../../lib/forms/formOfferMatchIo', () => ({
  readMatchPaper: async () => io.paper,
  readMatchCandidates: async (look: unknown) => {
    io.looks.push(look)
    if (io.lookFails) throw new Error('The lists did not read.')
    return io.candidates
  },
  tieMatch: async (...args: unknown[]) => {
    if (io.tieFails) throw new Error(io.tieFails)
    io.ties.push(args)
  },
}))

import { PaperDetailsOffer } from './PaperDetailsOffer'

/** Every name, address and number here is made up. */
function form(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  for (const k of ['legal_name', 'address', 'phone', 'email', 'signature'] as const) s = placeKind(s, k, 1, 'signer').schema
  return s
}
const ANSWERS = { legal_name: 'Harbor Line Supply Company, LLC', address: '410 Quarry Road, Cedar Bend, TX 70012', phone: '(512) 555-0142', email: 'dana@harborline.example' }
const HOUSE: OfferParty = {
  business: { table: 'supply_houses', id: 'h1', name: 'Harbor Line Supply', address: null, phone: '(512) 555-0100', email: undefined },
  person: { table: 'supply_house_contacts', id: 'r1', name: 'Dana Whitlow', email: null, phone: null, title: undefined },
}

function verdict(key: string): string | null {
  return document.querySelector(`[data-offer-row="${key}"]`)?.getAttribute('data-offer-verdict') ?? null
}

describe('PaperDetailsOffer', () => {
  beforeEach(() => {
    io.role = 'assistant'
    io.party = HOUSE
    io.reads = 0
    io.writes = []
    io.refuse = null
    io.readFails = false
    io.paper = null
    io.candidates = []
    io.looks = []
    io.ties = []
    io.tieFails = null
    io.lookFails = false
  })
  afterEach(cleanup)

  it('sets each answer beside the record and adds what is new in one press, holding the line that differs', async () => {
    renderWithProviders(<PaperDetailsOffer documentId="d1" schema={form()} values={ANSWERS} />)
    await screen.findByText('This paper was sent to Harbor Line Supply, so that is the record. Nothing below is saved until you press.')
    expect(screen.getByText('Supply house')).toBeTruthy()
    expect([verdict('address'), verdict('phone'), verdict('email'), verdict('legal_name')]).toEqual(['new', 'differs', 'new', 'stays'])
    expect(document.querySelector('[data-offer-held]')?.textContent).toBe('1 differs from ours. Press Keep ours or Use theirs on it.')
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 details · 1 differs ▸' }))
    await waitFor(() => expect(io.writes).toHaveLength(1))
    expect((io.writes[0] as OfferWrite[]).map((w) => `${w.table}.${w.column}`)).toEqual(['supply_houses.address', 'supply_house_contacts.email'])
    expect(await screen.findByText('Added 2 details.')).toBeTruthy()
    // The record is read again after the press, so a line that took reads as the record now stands.
    await waitFor(() => expect(io.reads).toBe(2))
  })

  it('Use theirs puts the differing line in the press, and Keep ours settles it with no write', async () => {
    renderWithProviders(<PaperDetailsOffer documentId="d1" schema={form()} values={ANSWERS} />)
    await screen.findByRole('button', { name: 'Add 2 details · 1 differs ▸' })
    fireEvent.click(screen.getByRole('button', { name: 'Use theirs' }))
    expect(screen.getByRole('button', { name: 'Add 3 details' })).toBeTruthy()
    expect(document.querySelector('[data-offer-held]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Keep ours' }))
    expect(screen.getByRole('button', { name: 'Add 2 details' })).toBeTruthy()
  })

  it('a write the database refuses is named with its reason, and the rest go on', async () => {
    io.refuse = 'address'
    renderWithProviders(<PaperDetailsOffer documentId="d1" schema={form()} values={ANSWERS} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add 2 details · 1 differs ▸' }))
    expect(await screen.findByText('Added 1 detail. 1 did not add.')).toBeTruthy()
    await waitFor(() => expect(document.querySelector('[data-offer-failed]')?.textContent).toBe('Mailing address was not added. Your role may not change that record.'))
  })

  it('says so when there is nothing new, and offers Add to a list for someone on no list', async () => {
    io.party = { business: { ...HOUSE.business!, address: ANSWERS.address, phone: ANSWERS.phone }, person: { ...HOUSE.person!, email: ANSWERS.email } }
    const first = renderWithProviders(<PaperDetailsOffer documentId="d1" schema={form()} values={ANSWERS} />)
    await waitFor(() => expect(document.querySelector('[data-offer-nothing]')?.textContent).toBe('Nothing new to add. Our record already has it, or it stays on the paper.'))
    expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull()
    first.unmount()
    io.party = { business: null, person: null }
    const onAddToList = vi.fn()
    renderWithProviders(<PaperDetailsOffer documentId="d2" schema={form()} values={ANSWERS} onAddToList={onAddToList} />)
    await screen.findByText('They are on no list yet. Add them to a list, and their details can be kept there.')
    fireEvent.click(screen.getByRole('button', { name: 'Add to a list' }))
    expect(onAddToList).toHaveBeenCalled()
  })

  it('names a record on file that holds their email, and one press ties the paper to it and reads the record', async () => {
    io.party = { business: null, person: null }
    io.paper = { contactId: 'c-unknown', signerName: 'Dana Whitlow', signerEmail: 'sent-to@example.com' }
    io.candidates = [
      { table: 'supply_house_contacts', id: 'r1', party: 'supply_house', personName: 'Dana Whitlow', businessName: 'Harbor Line Supply', email: 'Dana@HarborLine.example', phone: null },
      { table: 'customer_contact_persons', id: 'cp9', party: 'customer', personName: 'Someone Else', businessName: 'Cedar Bend Homes', email: 'other@example.com', phone: '512-555-0199' },
    ]
    const onTied = vi.fn()
    renderWithProviders(<PaperDetailsOffer documentId="d2" schema={form()} values={ANSWERS} onAddToList={() => {}} onTied={onTied} />)
    expect(await screen.findByText('Their email is Dana Whitlow’s, at Harbor Line Supply, a supply house.')).toBeTruthy()
    expect(io.looks).toEqual([{ email: 'dana@harborline.example', phone: '5125550142' }])
    expect(screen.getByText('We may have them on file already. Nothing is tied until you press.')).toBeTruthy()
    // The record that only came back from a loose read is not named, and Add to a list stays for a no.
    expect(document.querySelectorAll('[data-offer-match]')).toHaveLength(1)
    expect(screen.getByText('None of these is them?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add to a list' })).toBeTruthy()
    expect(io.ties).toEqual([])
    expect(onTied).not.toHaveBeenCalled()
    io.party = HOUSE
    fireEvent.click(screen.getByRole('button', { name: 'Add to Harbor Line Supply' }))
    await waitFor(() => expect(io.ties).toHaveLength(1))
    expect(io.ties[0]![0]).toBe('c-unknown')
    expect(io.ties[0]![1]).toMatchObject({ table: 'supply_house_contacts', id: 'r1', party: 'supply_house' })
    expect(await screen.findByText('Dana Whitlow is with Harbor Line Supply now. This paper came with them.')).toBeTruthy()
    // The card now sets the answers beside the record it was tied to.
    await waitFor(() => expect(verdict('address')).toBe('new'))
    expect(document.querySelector('[data-offer-matches]')).toBeNull()
    // Finding 999: the window's keeper is told once, so the list behind it stops saying Not on a list.
    expect(onTied).toHaveBeenCalledTimes(1)
  })

  it('a tie that fails says why and keeps the match, and a look that fails leaves Add to a list alone', async () => {
    io.party = { business: null, person: null }
    io.paper = { contactId: 'c-unknown', signerName: 'Dana Whitlow', signerEmail: '' }
    io.candidates = [{ table: 'supply_houses', id: 'h1', party: 'supply_house', personName: null, businessName: 'Harbor Line Supply', phone: '512.555.0142' }]
    io.tieFails = 'Someone has already said who they are. Close this and read the list again.'
    const onTied = vi.fn()
    const first = renderWithProviders(<PaperDetailsOffer documentId="d2" schema={form()} values={ANSWERS} onAddToList={() => {}} onTied={onTied} />)
    expect(await screen.findByText('Their phone is the one on file for Harbor Line Supply, a supply house.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add to Harbor Line Supply' }))
    expect(await screen.findByText('Someone has already said who they are. Close this and read the list again.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add to Harbor Line Supply' })).toBeTruthy()
    expect(onTied).not.toHaveBeenCalled()
    first.unmount()
    io.lookFails = true
    renderWithProviders(<PaperDetailsOffer documentId="d3" schema={form()} values={ANSWERS} onAddToList={() => {}} />)
    await screen.findByText('They are on no list yet. Add them to a list, and their details can be kept there.')
    await waitFor(() => expect(io.looks.length).toBeGreaterThan(1))
    expect(document.querySelector('[data-offer-matches]')).toBeNull()
    expect(screen.queryByText('None of these is them?')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add to a list' })).toBeTruthy()
  })

  it('draws nothing for a role that cannot write, or a form that asked nothing about the signer', async () => {
    io.role = 'estimator'
    const a = renderWithProviders(<PaperDetailsOffer documentId="d1" schema={form()} values={ANSWERS} />)
    expect(screen.queryByTestId('paper-details-offer')).toBeNull()
    expect(io.reads).toBe(0)
    a.unmount()
    io.role = 'dev'
    renderWithProviders(<PaperDetailsOffer documentId="d1" schema={placeKind(emptyFormSchema([{ width: 612, height: 792 }]), 'signature', 1, 'signer').schema} values={{}} />)
    expect(screen.queryByTestId('paper-details-offer')).toBeNull()
  })

  it('a record that does not read says so, with a press to read it again', async () => {
    io.readFails = true
    renderWithProviders(<PaperDetailsOffer documentId="d1" schema={form()} values={ANSWERS} />)
    expect(await screen.findByText(/The record refused the read\./)).toBeTruthy()
    io.readFails = false
    fireEvent.click(screen.getByRole('button', { name: 'Read it again' }))
    await screen.findByRole('button', { name: 'Add 2 details · 1 differs ▸' })
  })
})
