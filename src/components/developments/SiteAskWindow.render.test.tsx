// @vitest-environment jsdom
/**
 * **Ask every outside company on this site** (punch list #439), over a fake io: it lists who is on the site with who
 * signs and where each stands, asks the ticked ones in one press, keeps going past one that fails and names it with
 * its reason, and never asks a company that signed or is held. Every company here is made up. Nothing is sent.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../../hooks/useAuth', async () => (await import('../../test/renderSmokeMocks')).useAuthModuleMock({ role: 'controller' }))

import type { PaperSite } from '../../lib/addresses/paperSite'
import type { SiteAskIo } from '../../lib/addresses/siteAskIo'
import { SITE_WHY, whyAwarded, whyGc, whyWorkOrder, type SiteCompanySeen } from '../../lib/addresses/siteCompanies'
import type { AgreementsSendBook } from '../../lib/documents/agreementsSendIo'
import { normalizeAddressKey } from '../../lib/developments/notInIt'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { SiteAskPress } from './SiteAskPress'
import { SiteAskWindow } from './SiteAskWindow'

const SITE: PaperSite = { kind: 'development', developmentId: 'dev-1', name: 'Larkspur Row' }
const REACH = { jobs: [{ id: 'job-1', number: '2391', gcCustomerId: 'c-1' }], bidIds: ['bid-1'] }
const PAPER = 'Vendor secrecy agreement (sample)'

const seen: SiteCompanySeen[] = [
  { kind: 'supply_house', id: 'sh-1', name: 'Hill Country Supply (sample)', why: SITE_WHY.jobAccount, signer: { name: 'Pat Rivera', email: 'pat@example.com' } },
  { kind: 'gc', id: 'c-1', name: 'Sample Builders', why: whyGc('2391'), signer: { name: 'Morgan Diaz', email: 'morgan@example.com' } },
  { kind: 'trade', id: 't-1', name: 'Sample Electric Co.', why: whyAwarded('Electrical'), signer: { name: 'Dana Ortiz', email: 'dana@example.com' } },
  { kind: 'supply_house', id: 'sh-2', name: 'Lone Star Pipe (sample)', why: SITE_WHY.priceRequest, signer: null },
]
const SUB: SiteCompanySeen = { kind: 'sub', id: 'p-1', name: 'Sample Tile Crew', why: whyWorkOrder('2391'), signer: { name: 'Lee Tran', email: 'lee@example.com' } }
const doc = (person: string, status: string, over: Record<string, unknown> = {}) => ({ id: `d-${person}`, person_name: person, document_name: PAPER, status, site_development_id: 'dev-1', site_address_key: null, sent_at: null, signed_at: null, signer_last_viewed_at: null, ...over })
const book = (ticked = true): AgreementsSendBook =>
  ({
    book: [{ id: 'b-1', document_name: PAPER, book_body_html: '<p>Placeholder words.</p>', book_body_format: 'html', audience: 'staff', tags: ticked ? ['secrecy'] : [] }],
    personDocuments: [doc('party:c-gc', 'sent', { sent_at: '2026-11-26T15:00:00Z' }), doc('party:c-trade', 'signed', { signed_at: '2026-11-20', sent_at: '2026-11-19T15:00:00Z' })],
    rosterNames: [],
    roster: [],
  }) as unknown as AgreementsSendBook

function fakeIo(over: Partial<SiteAskIo> = {}): SiteAskIo {
  return {
    readBook: vi.fn(async () => book()),
    readCompanies: vi.fn(async () => seen),
    paperNamesOf: vi.fn(async (c) => (c.key === 'gc:c-1' ? ['party:c-gc'] : c.key === 'trade:t-1' ? ['party:c-trade'] : [])),
    ask: vi.fn(async () => undefined),
    ...over,
  }
}
const open = (io: SiteAskIo) => renderWithProviders(<SiteAskWindow site={SITE} siteLabel="Larkspur Row" reach={REACH} onClose={() => {}} io={io} readPlaceAnswers={async () => []} />)
const rowOf = (name: string) => screen.getByRole('checkbox', { name }).closest('[data-site-ask-row]') as HTMLElement
/** Press the blue press, then the confirm that names who is emailed: the two presses a send takes. */
async function pressAsk(count: 1 | 2) {
  const noun = count === 1 ? 'company' : 'companies'
  fireEvent.click(await screen.findByRole('button', { name: `Ask ${count} ${noun} to sign` }))
  fireEvent.click(await screen.findByRole('button', { name: `Email ${count} ${noun}` }))
}

afterEach(() => cleanup())

describe('Ask every outside company on this site', () => {
  it('lists who is on the site, who signs, and where each stands, with the button’s count', async () => {
    const io = fakeIo()
    open(io)
    expect(await screen.findByRole('button', { name: 'Ask 2 companies to sign' })).toBeTruthy()
    expect(io.readCompanies).toHaveBeenCalledWith(REACH)
    expect(screen.getByText('Larkspur Row')).toBeTruthy()
    expect(screen.getByText(PAPER)).toBeTruthy()
    const supply = rowOf('Hill Country Supply (sample)')
    expect(supply.getAttribute('data-site-ask-row')).toBe('ready')
    expect(within(supply).getByText('Supply house · has a job account here')).toBeTruthy()
    expect(within(supply).getByText('Pat Rivera · pat@example.com')).toBeTruthy()
    // A paper that is out goes again, and says it was never opened.
    const gc = rowOf('Sample Builders')
    expect(gc.getAttribute('data-site-ask-row')).toBe('out')
    expect(within(gc).getByText('sent Nov 26, never opened')).toBeTruthy()
    // A company that signed is never asked. A company with nobody to sign is held, with where to add one.
    const trade = rowOf('Sample Electric Co.')
    expect(within(trade).getByText('signed Nov 20')).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: 'Sample Electric Co.' }) as HTMLInputElement).disabled).toBe(true)
    const held = rowOf('Lone Star Pipe (sample)')
    expect(held.getAttribute('data-site-ask-row')).toBe('held')
    expect(held.textContent).toContain('Held: no email on file.')
    expect(held.textContent).toContain('Add a rep with an email on Materials, under Supply Houses.')
    expect(screen.getByText('1 has signed. 1 is held. Sample Builders is sent its paper again.')).toBeTruthy()
    expect(io.ask).not.toHaveBeenCalled()
  })

  it('asks only the ticked companies, each by the site and the paper, and reads the site again', async () => {
    const io = fakeIo()
    open(io)
    await screen.findByRole('button', { name: 'Ask 2 companies to sign' })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sample Builders' }))
    await settle()
    await pressAsk(1)
    await waitFor(() => expect(io.ask).toHaveBeenCalledTimes(1))
    const sent = vi.mocked(io.ask).mock.calls[0]![0]
    expect(sent.company.key).toBe('supply_house:sh-1')
    expect(sent.documentName).toBe(PAPER)
    expect(sent.site).toEqual(SITE)
    expect(await screen.findByText('Asked 1 company.')).toBeTruthy()
    await waitFor(() => expect(io.readBook).toHaveBeenCalledTimes(2))
    // A second press does not ask the same company twice: its tick came off.
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Hill Country Supply (sample)' }) as HTMLInputElement).checked).toBe(false))
    expect(screen.getByRole('button', { name: 'Nobody to ask' })).toBeTruthy()
  })

  it('keeps going past a company that fails, and names it with its reason', async () => {
    const ask = vi.fn(async ({ company }: { company: { key: string } }) => {
      if (company.key === 'supply_house:sh-1') throw new Error('The address bounced.')
    })
    const io = fakeIo({ ask: ask as never })
    open(io)
    await pressAsk(2)
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(2))
    const failed = await screen.findByTestId('site-ask-failed')
    expect(failed.textContent).toContain('1 company did not send. It stays here with the reason.')
    expect(failed.textContent).toContain('Hill Country Supply (sample): The address bounced.')
  })

  it('with no paper ticked Secrecy agreement it says so, and asks nobody', async () => {
    const io = fakeIo({ readBook: vi.fn(async () => book(false)) })
    open(io)
    expect(await screen.findByText('Nothing in the Contract library is marked as a secrecy agreement yet.')).toBeTruthy()
    // The line leads to where a paper is ticked, with a press a finger takes (finding 441).
    const door = screen.getByRole('link', { name: 'Open the Contract library' }) as HTMLAnchorElement
    expect(door.getAttribute('href')).toBe('/people?tab=contracts')
    expect(door.style.minHeight).toBe('44px')
    expect(door.closest('[data-empty-state]')?.textContent).toBe('Nothing in the Contract library is marked as a secrecy agreement yet. Open the Contract library to tick one, then come back here.')
    expect(screen.queryByRole('button', { name: /^Ask / })).toBeNull()
  })

  it('with no outside company on the site it says so', async () => {
    open(fakeIo({ readCompanies: vi.fn(async () => []) }))
    expect(await screen.findByText(/No company is on a job or a bid at this site yet\./)).toBeTruthy()
  })

  it('a read that fails draws the retry panel with its reason', async () => {
    open(fakeIo({ readCompanies: vi.fn(async () => Promise.reject(new Error('permission denied for table bid_rfqs'))) }))
    expect(await screen.findByText(/permission denied for table bid_rfqs/)).toBeTruthy()
  })
})

describe('a roster sub on the site', () => {
  it('is asked as any company is, by the sub’s own name, and shows signed once the sub signed for the site', async () => {
    const io = fakeIo({ readCompanies: vi.fn(async () => [SUB]), paperNamesOf: vi.fn(async (c) => (c.kind === 'sub' ? ['Lee Tran'] : [])) })
    open(io)
    await pressAsk(1)
    await waitFor(() => expect(io.ask).toHaveBeenCalledTimes(1))
    expect(vi.mocked(io.ask).mock.calls[0]![0].company.key).toBe('sub:p-1')
    cleanup()
    const signed = fakeIo({
      readCompanies: vi.fn(async () => [SUB]),
      paperNamesOf: vi.fn(async () => ['Lee Tran']),
      readBook: vi.fn(async () => ({ ...book(), personDocuments: [doc('Lee Tran', 'signed', { signed_at: '2026-11-21' })] }) as never),
    })
    open(signed)
    expect(await screen.findByText('signed Nov 21')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nobody to ask' })).toBeTruthy()
  })
})

describe('a company that signed a paper sent from Send a paper, which names the site’s address', () => {
  // Made up. The paper names the address of one of the development's jobs, and no development.
  const ADDRESS = '118 Old Quarry Trl, Sampleton, TX'
  const KEY = normalizeAddressKey(ADDRESS)
  const atAddress = (status: string, over: Record<string, unknown> = {}) => doc('party:c-supply', status, { site_development_id: null, site_address_key: KEY, ...over })
  const io = (docs: unknown[]) => fakeIo({ readBook: vi.fn(async () => ({ ...book(), personDocuments: docs }) as never), paperNamesOf: vi.fn(async (c) => (c.key === 'supply_house:sh-1' ? ['party:c-supply'] : [])) })
  const openAt = (over: SiteAskIo, addresses?: string[]) =>
    renderWithProviders(<SiteAskWindow site={SITE} siteLabel="Larkspur Row" {...(addresses ? { addresses } : {})} only={[seen[0]!]} onClose={() => {}} io={over} readPlaceAnswers={async () => []} />)

  it('reads as signed and is not asked a second time', async () => {
    const fake = io([atAddress('signed', { signed_at: '2026-11-20' })])
    openAt(fake, [ADDRESS])
    expect(await screen.findByText('signed Nov 20')).toBeTruthy()
    expect(rowOf('Hill Country Supply (sample)').getAttribute('data-site-ask-row')).toBe('signed')
    expect(screen.getByRole('button', { name: 'Nobody to ask' })).toBeTruthy()
    expect(fake.ask).not.toHaveBeenCalled()
  })

  it('a copy that is out there goes again by the site with its addresses, so the send lands on that copy', async () => {
    const fake = io([atAddress('sent', { sent_at: '2026-11-26T15:00:00Z' })])
    openAt(fake, [ADDRESS])
    await pressAsk(1)
    await waitFor(() => expect(fake.ask).toHaveBeenCalledTimes(1))
    expect(rowOf('Hill Country Supply (sample)').getAttribute('data-site-ask-row')).toBe('out')
    const site = vi.mocked(fake.ask).mock.calls[0]![0].site
    expect(site.kind === 'development' && [...(site.addressKeys ?? [])]).toEqual([KEY])
  })

  it('a paper for another address is no paper of this site', async () => {
    openAt(io([atAddress('signed', { signed_at: '2026-11-20', site_address_key: normalizeAddressKey('801 Magnolia Cove, Exampleville, TX') })]), [ADDRESS])
    expect(await screen.findByRole('button', { name: 'Ask 1 company to sign' })).toBeTruthy()
    expect(rowOf('Hill Country Supply (sample)').getAttribute('data-site-ask-row')).toBe('ready')
  })

  it('with no address handed in, only a paper that names the development counts, as before', async () => {
    openAt(io([atAddress('signed', { signed_at: '2026-11-20' })]))
    expect(await screen.findByRole('button', { name: 'Ask 1 company to sign' })).toBeTruthy()
  })
})

describe('the confirm before any email goes (finding 530)', () => {
  it('names every company it would email, with who signs and the address, and sends nothing until its own press', async () => {
    const io = fakeIo()
    open(io)
    fireEvent.click(await screen.findByRole('button', { name: 'Ask 2 companies to sign' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm.textContent).toContain('Email 2 companies?')
    expect(confirm.textContent).toContain(`2 emails go out now, each with ${PAPER} and its own signing link, for Larkspur Row. An email cannot be taken back.`)
    expect(confirm.textContent).toContain('Hill Country Supply (sample): Pat Rivera, pat@example.com')
    // A paper that is out goes again, and the confirm says so beside its company.
    expect(confirm.textContent).toContain('Sample Builders: Morgan Diaz, morgan@example.com. Its paper is sent again.')
    // A signed company and a held one are not on it.
    expect(confirm.textContent).not.toContain('Sample Electric Co.')
    expect(confirm.textContent).not.toContain('Lone Star Pipe')
    expect(io.ask).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Email 2 companies' }))
    await waitFor(() => expect(io.ask).toHaveBeenCalledTimes(2))
  })

  it('Cancel sends nothing, and the window is as it was', async () => {
    const io = fakeIo()
    open(io)
    fireEvent.click(await screen.findByRole('button', { name: 'Ask 2 companies to sign' }))
    await screen.findByRole('alertdialog')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(io.ask).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Ask 2 companies to sign' })).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: 'Hill Country Supply (sample)' }) as HTMLInputElement).checked).toBe(true)
  })

  it('an unticked company is not on the confirm and is not emailed', async () => {
    const io = fakeIo()
    open(io)
    await screen.findByRole('button', { name: 'Ask 2 companies to sign' })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sample Builders' }))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Ask 1 company to sign' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm.textContent).toContain('One email goes out now')
    expect(confirm.textContent).not.toContain('Sample Builders')
  })
})

describe('handed its companies', () => {
  it('lists exactly those, and does not read the site’s own', async () => {
    const io = fakeIo()
    renderWithProviders(<SiteAskWindow site={SITE} siteLabel="Larkspur Row" only={[seen[0]!]} onClose={() => {}} io={io} readPlaceAnswers={async () => []} />)
    expect(await screen.findByRole('button', { name: 'Ask 1 company to sign' })).toBeTruthy()
    expect(io.readCompanies).not.toHaveBeenCalled()
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  })
})

describe('the door on a development’s page', () => {
  it('is drawn for the office’s four roles, says what it does, and opens the window', async () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) {
      renderWithProviders(<SiteAskPress role={role} site={SITE} reach={REACH} io={fakeIo()} />)
      expect(screen.getByText('Ask each one to sign this site’s secrecy agreement, in one press.')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Ask every outside company on this site…' })).toBeTruthy()
      cleanup()
    }
    const onAsked = vi.fn()
    renderWithProviders(<SiteAskPress role="controller" site={SITE} reach={REACH} io={fakeIo()} onAsked={onAsked} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask every outside company on this site…' }))
    expect(await screen.findByRole('dialog', { name: 'Ask every outside company on this site' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Not yet' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // The page reads the site's papers again when the window closes.
    expect(onAsked).toHaveBeenCalledTimes(1)
  })

  it('is not drawn for an estimator, who reads the site’s papers and sends none, nor for the crew', () => {
    for (const role of ['estimator', 'helpers', 'superintendent', 'subcontractor', 'primary', null]) {
      const view = renderWithProviders(<SiteAskPress role={role} site={SITE} reach={REACH} io={fakeIo()} />)
      expect(view.container.querySelector('[data-testid="site-ask-press"]')).toBeNull()
      cleanup()
    }
  })
})

describe('whoever else holds the site’s paper (finding 531)', () => {
  const others = (over: Partial<SiteAskIo> = {}) =>
    fakeIo({
      readBook: vi.fn(async () => ({ ...book(), personDocuments: [...book().personDocuments, doc('party:c-other', 'signed', { signed_at: '2026-11-21' }), doc('Pat Tallman', 'signed', { signed_at: '2026-11-22' })] }) as unknown as AgreementsSendBook),
      otherHolders: vi.fn(async (ids: ReadonlyArray<string>) =>
        ids.map((id) => ({ id, person_name: 'party:c-other', document_name: PAPER, status: 'signed', signed_at: '2026-11-21', sent_at: null, signer_last_viewed_at: null, party_name: 'Tallgrass Supply Co.', signer_printed_name: 'Lena Park' })),
      ),
      ...over,
    })

  it('lists a company that signed for the site and is on no job or bid here, and asks it nothing', async () => {
    const io = others()
    open(io)
    const block = await screen.findByTestId('site-ask-others')
    // Only the outside party's paper is asked about: our own person's paper for the site is never named.
    expect(io.otherHolders).toHaveBeenCalledWith(['d-party:c-other'])
    expect(within(block).getByText('Others with this paper for the site')).toBeTruthy()
    expect(within(block).getByText('These are on no job or bid here. This window sends them nothing.')).toBeTruthy()
    const row = block.querySelector('[data-site-ask-other]') as HTMLElement
    expect(row.getAttribute('data-site-ask-other')).toBe('signed')
    expect(row.textContent).toBe('Tallgrass Supply Co.signed Nov 21Lena Park')
    // It is no row a press asks: the count of companies to ask is what it was.
    expect(within(block).queryByRole('checkbox')).toBeNull()
    expect(screen.getByRole('button', { name: 'Ask 2 companies to sign' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('Pat Tallman')
  })

  it('with every paper held by a listed company the block is not drawn, and nothing more is read', async () => {
    const io = fakeIo({ otherHolders: vi.fn(async () => []) })
    open(io)
    await screen.findByRole('button', { name: 'Ask 2 companies to sign' })
    expect(screen.queryByTestId('site-ask-others')).toBeNull()
    expect(io.otherHolders).not.toHaveBeenCalled()
  })

  it('a site with no company on a job or a bid still says who holds its paper', async () => {
    open(others({ readCompanies: vi.fn(async () => []) }))
    const block = await screen.findByTestId('site-ask-others')
    expect(block.textContent).toContain('Tallgrass Supply Co.')
  })

  it('a read of them that fails says so, and the list above still asks', async () => {
    open(others({ otherHolders: vi.fn(async () => Promise.reject(new Error('TypeError: Failed to fetch'))) }))
    const block = await screen.findByTestId('site-ask-others')
    expect(block.textContent).toContain('Who else holds this paper for the site did not read.')
    expect(screen.getByRole('button', { name: 'Ask 2 companies to sign' })).toBeTruthy()
  })
})
