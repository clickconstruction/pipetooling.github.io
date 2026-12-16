/**
 * The names a company's papers are kept under, as the ask window reads them (punch list #439, finding 531). A paper
 * sent to a person on file at a company is filed under that person's own contact, so the window must look there too,
 * or a company that signed is asked again. Recording fakes stand in for the database: nothing is written or sent.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  /** Rows a table answers, by table. */
  rows: {} as Record<string, Array<{ id: string }>>,
  reads: [] as Array<{ table: string; calls: Array<[string, unknown[]]> }>,
  /** What the address look-up answers. */
  known: null as null | { contactId: string },
  asked: [] as string[],
}))

vi.mock('../supabase', () => {
  const builder = (table: string) => {
    const read = { table, calls: [] as Array<[string, unknown[]]> }
    db.reads.push(read)
    const b: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_t, op: string) => {
          if (op === 'then') return (resolve: (v: unknown) => unknown) => Promise.resolve({ data: db.rows[table] ?? [], error: null }).then(resolve)
          return (...args: unknown[]) => {
            read.calls.push([op, args])
            return b
          }
        },
      },
    )
    return b
  }
  return { supabase: { from: (table: string) => builder(table), rpc: async () => ({ data: null, error: null }), auth: { getSession: async () => ({ data: { session: null } }) } } }
})
vi.mock('../documents/agreementsSendIo', () => ({ readAgreementsSendBook: async () => ({ book: [], personDocuments: [], rosterNames: [], roster: [] }) }))
vi.mock('./siteCompaniesIo', () => ({ readSiteCompanies: async () => [] }))
vi.mock('../contracts/personPaperSendIo', () => ({ materializeQuickSendRow: async () => 'd-new', sendPersonPaperForSignature: async () => undefined }))

import { findCompanyPeopleContacts } from '../documents/paperPartyIo'
import type { SiteCompany } from './siteCompanies'
import { supabaseSiteAskIo } from './siteAskIo'

const company = (over: Partial<SiteCompany>): SiteCompany => ({ key: 'supply_house:sh-1', kind: 'supply_house', id: 'sh-1', name: 'Tallgrass Supply Co.', whys: [], signer: { name: 'Lena Park', email: 'lena@tallgrass.example' }, ...over })

beforeEach(() => {
  db.rows = {}
  db.reads.length = 0
  db.known = null
})

describe('the contacts of the people on file at a company', () => {
  it('reads the reps of a supply house, then the contacts that point at them', async () => {
    db.rows = { supply_house_contacts: [{ id: 'r1' }, { id: 'r2' }], contacts: [{ id: 'c-rep' }] }
    expect(await findCompanyPeopleContacts({ table: 'supply_houses', id: 'sh-1' })).toEqual(['c-rep'])
    expect(db.reads.map((r) => r.table)).toEqual(['supply_house_contacts', 'contacts'])
    expect(db.reads[0]!.calls.slice(0, 2)).toEqual([
      ['select', ['id']],
      ['eq', ['supply_house_id', 'sh-1']],
    ])
    expect(db.reads[1]!.calls.slice(0, 2)).toEqual([
      ['select', ['id']],
      ['in', ['supply_house_contact_id', ['r1', 'r2']]],
    ])
  })

  it('a customer’s people and a trade company’s people are found by their own tables and columns', async () => {
    db.rows = { customer_contact_persons: [{ id: 'p1' }], gc_company_people: [{ id: 'g1' }], contacts: [{ id: 'c-x' }] }
    await findCompanyPeopleContacts({ table: 'customers', id: 'c-1' })
    await findCompanyPeopleContacts({ table: 'gc_companies', id: 't-1' })
    expect(db.reads.map((r) => `${r.table}:${JSON.stringify(r.calls[1])}`)).toEqual([
      'customer_contact_persons:["eq",["customer_id","c-1"]]',
      'contacts:["in",["customer_contact_person_id",["p1"]]]',
      'gc_company_people:["eq",["company_id","t-1"]]',
      'contacts:["in",["gc_company_person_id",["g1"]]]',
    ])
  })

  it('a company with nobody on file asks nothing of contacts, and writes nothing', async () => {
    expect(await findCompanyPeopleContacts({ table: 'supply_houses', id: 'sh-9' })).toEqual([])
    expect(db.reads.map((r) => r.table)).toEqual(['supply_house_contacts'])
    for (const r of db.reads) for (const [op] of r.calls) expect(['insert', 'update', 'delete', 'upsert']).not.toContain(op)
  })
})

describe('the names a company’s papers are kept under', () => {
  it('a supply house: its own contacts and each rep’s, once each', async () => {
    db.rows = { contacts: [{ id: 'c-own' }, { id: 'c-rep' }], supply_house_contacts: [{ id: 'r1' }] }
    const names = await supabaseSiteAskIo.paperNamesOf(company({}))
    // The fake answers every read of `contacts` alike, so each contact is found by both reads and named once.
    expect(names).toEqual(['party:c-own', 'party:c-rep'])
    expect(db.reads.map((r) => r.table).sort()).toEqual(['contacts', 'contacts', 'supply_house_contacts'])
  })

  it('a trade company is read as a company too: its own contacts and its people’s', async () => {
    db.rows = { contacts: [{ id: 'c-trade' }], gc_company_people: [{ id: 'g1' }] }
    const names = await supabaseSiteAskIo.paperNamesOf(company({ key: 'trade:t-1', kind: 'trade', id: 't-1', signer: null }))
    expect(names).toEqual(['party:c-trade'])
    expect(db.reads.some((r) => r.table === 'contacts' && r.calls.some(([op, args]) => op === 'eq' && args[0] === 'gc_company_id' && args[1] === 't-1'))).toBe(true)
    expect(db.reads.some((r) => r.table === 'gc_company_people')).toBe(true)
  })

  it('a roster sub’s own paper is under the sub’s own name, and no contact is read', async () => {
    const names = await supabaseSiteAskIo.paperNamesOf(company({ key: 'sub:p-1', kind: 'sub', id: 'p-1', signer: { name: 'Lee Tran', email: 'lee@example.com' } }))
    expect(names).toEqual(['Lee Tran'])
    expect(db.reads).toEqual([])
  })
})
