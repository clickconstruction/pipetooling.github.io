/**
 * A site's ask sends a form filled in ahead (punch list #452, the third door): after the company's row is written and
 * before its email goes, from the company's own record and its signer, and never from the site. A fill that fails
 * never holds the send. Recording fakes stand in for the database: nothing is written or sent. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyFormSchema, type FormSchema } from '../forms/formSchema'
import { placeKind } from '../forms/formKinds'

const io = vi.hoisted(() => ({
  order: [] as string[],
  schema: null as unknown,
  seeds: [] as Array<{ docId: string; values: Record<string, unknown>; covers: string[] }>,
  partyReads: [] as unknown[],
  personReads: [] as string[],
  recordFails: false,
  fillFails: false,
}))
vi.mock('../supabase', () => ({ supabase: { from: () => ({}), rpc: async () => ({ data: null, error: null }) } }))
vi.mock('../documents/agreementsSendIo', () => ({ readAgreementsSendBook: async () => ({ book: [], personDocuments: [], rosterNames: [], roster: [] }) }))
vi.mock('./siteCompaniesIo', () => ({ readSiteCompanies: async () => [] }))
vi.mock('../documents/paperPartyIo', () => ({
  readPartyContact: async () => 'contact-1',
  makeContactForAddress: async () => 'contact-new',
  findPartyContacts: async () => [],
  findCompanyPeopleContacts: async () => [],
  readContactForAddress: async () => null,
}))
vi.mock('../contracts/personPaperSendIo', () => ({
  materializeQuickSendRow: async () => {
    io.order.push('row')
    return 'd-new'
  },
  sendPersonPaperForSignature: async () => {
    io.order.push('send')
  },
}))
vi.mock('../forms/formSeedIo', () => ({
  readFormSchema: async () => io.schema,
  readPartyRecordFacts: async (business: unknown) => {
    io.partyReads.push(business)
    if (io.recordFails) throw new Error('The record did not read.')
    return { partyName: 'Tallgrass Supply Co.', partyAddress: '410 Quarry Road, Cedar Bend, TX 70012', partyPhone: '5125550100', partyEmail: null }
  },
  readPersonRecordFacts: async (id: string) => {
    io.personReads.push(id)
    return { partyName: 'Solis Mechanical LLC', partyAddress: '12 Mill Lane, Cedar Bend, TX 70012', partyPhone: '5125550142', partyEmail: 'ray@example.com' }
  },
  writeSeedValues: async (docId: string, values: Record<string, unknown>, covers: string[]) => {
    io.order.push('fill')
    if (io.fillFails) throw new Error('The row refused it.')
    io.seeds.push({ docId, values, covers })
    return Object.keys(values).length
  },
}))

import type { AgreementsSendBook } from '../documents/agreementsSendIo'
import type { PaperSite } from './paperSite'
import type { SiteCompany } from './siteCompanies'
import { supabaseSiteAskIo } from './siteAskIo'

function form(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  for (const k of ['signer_name', 'legal_name', 'title', 'address', 'phone', 'email', 'signature'] as const) s = placeKind(s, k, 1, 'signer').schema
  return s
}

const SITE = { kind: 'development', developmentId: 'dev-1' } as unknown as PaperSite
const entry = (formId: string | null) => ({ id: 'entry-1', document_name: 'Site secrecy', book_body_html: formId ? null : '<p>Words</p>', book_body_format: 'html', canonical_document_url: null, form_template_id: formId, book_version_date: null, updated_at: null })
const book = (formId: string | null, personDocuments: unknown[] = []): AgreementsSendBook => ({ book: [entry(formId)], personDocuments, rosterNames: [], roster: [] }) as unknown as AgreementsSendBook
const house: SiteCompany = { key: 'supply_house:sh-1', kind: 'supply_house', id: 'sh-1', name: 'Tallgrass Supply Co.', whys: [], signer: { name: 'Lena Park', email: 'lena@tallgrass.example' } }
const sub: SiteCompany = { key: 'sub:p-1', kind: 'sub', id: 'p-1', name: 'Solis Mechanical LLC', whys: [], signer: { name: 'Ray Solis', email: 'ray@example.com' } }
const ask = (company: SiteCompany, b: AgreementsSendBook) => supabaseSiteAskIo.ask({ company, documentName: 'Site secrecy', site: SITE, book: b, answers: [] })

beforeEach(() => {
  io.order = []
  io.schema = form()
  io.seeds = []
  io.partyReads = []
  io.personReads = []
  io.recordFails = false
  io.fillFails = false
})

describe('a site’s ask, when the paper is a form', () => {
  it('fills a company’s form from its record and its signer, between the row and the send', async () => {
    await ask(house, book('form-1'))
    expect(io.order).toEqual(['row', 'fill', 'send'])
    expect(io.partyReads).toEqual([{ table: 'supply_houses', id: 'sh-1' }])
    expect(io.seeds).toEqual([
      {
        docId: 'd-new',
        values: { signer_name: 'Lena Park', legal_name: 'Tallgrass Supply Co.', address: '410 Quarry Road, Cedar Bend, TX 70012', phone: '(512) 555-0100', email: 'lena@tallgrass.example' },
        covers: ['signer_name', 'legal_name', 'title', 'address', 'phone', 'email'],
      },
    ])
  })

  it('fills a sub’s own form from their trade company, and leaves the roster’s lines to the roster', async () => {
    await ask(sub, book('form-1'))
    expect(io.order).toEqual(['row', 'fill', 'send'])
    expect(io.personReads).toEqual(['p-1'])
    expect(io.seeds).toEqual([{ docId: 'd-new', values: { legal_name: 'Solis Mechanical LLC', address: '12 Mill Lane, Cedar Bend, TX 70012' }, covers: ['legal_name', 'title', 'address'] }])
  })

  it('a paper of words is sent as it was, with no read of a form or a record', async () => {
    await ask(house, book(null))
    expect(io.order).toEqual(['row', 'send'])
    expect(io.partyReads).toEqual([])
  })

  it('a record that does not read still fills the company’s name and its signer', async () => {
    io.recordFails = true
    await ask(house, book('form-1'))
    expect(io.order).toEqual(['row', 'fill', 'send'])
    expect(io.seeds[0]!.values).toEqual({ signer_name: 'Lena Park', legal_name: 'Tallgrass Supply Co.', email: 'lena@tallgrass.example' })
  })

  it('a fill that fails never holds the send', async () => {
    io.fillFails = true
    await expect(ask(house, book('form-1'))).resolves.toBeUndefined()
    expect(io.order).toEqual(['row', 'fill', 'send'])
  })

  it('a copy that is already out goes again as it went, with nothing written over it', async () => {
    const out = { id: 'd-out', person_name: 'party:contact-1', document_name: 'Site secrecy', status: 'sent', lineage_version: 1, sent_at: '2026-12-01T00:00:00Z', signer_last_viewed_at: null, signed_at: null, url: null, signing_body_html: null, signing_body_format: 'html', canonical_document_url: 'https://example.com/form.pdf', site_development_id: 'dev-1', site_address_key: null, applied_contract_template_document_id: 'entry-1' }
    await ask(house, book('form-1', [out]))
    expect(io.order).toEqual(['send'])
  })
})
