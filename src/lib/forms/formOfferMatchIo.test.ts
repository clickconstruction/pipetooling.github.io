/**
 * The reads and the tie behind a match for someone on no list (punch list #452): which lists are read and how, and
 * what the tie names the paper's contact as. Every name and number here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  reads: [] as Array<{ table: string; column?: string; pattern?: string; live?: string; ids?: string[] }>,
  rows: {} as Record<string, Array<Record<string, unknown>>>,
  named: [] as unknown[][],
  listPerson: null as null | { contactId: string; name: string; email: string; company: string },
}))
vi.mock('../supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => {
        const read: { table: string; column?: string; pattern?: string; live?: string; ids?: string[] } = { table }
        db.reads.push(read)
        const answer = { data: db.rows[table] ?? [], error: null }
        const q = {
          ilike: (column: string, pattern: string) => {
            read.column = column
            read.pattern = pattern
            return q
          },
          is: (column: string) => {
            read.live = column
            return q
          },
          limit: async () => answer,
          in: async (_c: string, ids: string[]) => {
            read.ids = ids
            return answer
          },
        }
        return q
      },
    }),
  },
}))
vi.mock('../documents/paperPartyIo', () => ({
  namePartyContact: async (...args: unknown[]) => {
    db.named.push(args)
    return 'c1'
  },
  readListPerson: async () => {
    if (!db.listPerson) throw new Error('This paper is filed under a person, so there is nobody to add.')
    return db.listPerson
  },
}))

import { readMatchCandidates, readMatchPaper, tieMatch } from './formOfferMatchIo'

beforeEach(() => {
  db.reads = []
  db.rows = {}
  db.named = []
  db.listPerson = null
})

describe('readMatchCandidates', () => {
  it('reads an email as an exact pattern in the five lists that keep one, and leaves out what is archived or removed', async () => {
    await readMatchCandidates({ email: 'd_w@harborline.example', phone: null })
    const looked = db.reads.filter((r) => r.column)
    expect(looked.map((r) => `${r.table}.${r.column}`)).toEqual(['customer_contact_persons.email', 'supply_house_contacts.email', 'gc_company_people.email', 'gc_companies.email', 'customers.billing_email'])
    expect(new Set(looked.map((r) => r.pattern))).toEqual(new Set(['d\\_w@harborline.example']))
    expect(looked.filter((r) => r.live).map((r) => `${r.table}.${r.live}`)).toEqual(['supply_house_contacts.archived_at', 'gc_company_people.removed_at', 'customers.archived_at'])
  })

  it('reads a phone by its last four digits in the four lists that keep one', async () => {
    await readMatchCandidates({ email: null, phone: '5125550142' })
    const looked = db.reads.filter((r) => r.column)
    expect(looked.map((r) => `${r.table}.${r.column}`)).toEqual(['customer_contact_persons.phone', 'supply_house_contacts.phone', 'supply_houses.phone', 'gc_companies.phone'])
    expect(new Set(looked.map((r) => r.pattern))).toEqual(new Set(['%0142%']))
  })

  it('names each person with their company, and reads nothing with nothing to look for', async () => {
    db.rows = {
      supply_house_contacts: [{ id: 'r1', name: '', label: 'Counter', email: 'dana@harborline.example', phone: null, supply_house_id: 'h1' }],
      supply_houses: [{ id: 'h1', name: 'Harbor Line Supply' }],
    }
    const found = await readMatchCandidates({ email: 'dana@harborline.example', phone: null })
    expect(found.find((c) => c.table === 'supply_house_contacts')).toMatchObject({ id: 'r1', party: 'supply_house', personName: 'Counter', businessName: 'Harbor Line Supply' })
    db.reads = []
    expect(await readMatchCandidates({ email: null, phone: null })).toEqual([])
    expect(db.reads).toEqual([])
    // A star would read as a wild card, so such an address is not looked for at all.
    await readMatchCandidates({ email: '*@harborline.example', phone: null })
    expect(db.reads).toEqual([])
  })
})

describe('the tie', () => {
  it('a person on file is the record itself, and a customer matched by its billing address is the customer', async () => {
    await tieMatch('c-unknown', { table: 'supply_house_contacts', id: 'r1', party: 'supply_house', personName: 'Dana Whitlow' }, 'Dana Whitlow')
    await tieMatch('c-unknown', { table: 'customers', id: 'cu1', party: 'customer', personName: null }, 'Noor Haddad')
    expect(db.named).toEqual([
      ['c-unknown', { table: 'supply_house_contacts', id: 'r1' }, 'supply_house', undefined],
      ['c-unknown', { table: 'customers', id: 'cu1' }, 'customer', undefined],
    ])
  })

  it('on a supply house’s or a trade company’s own row the signer is named as someone there', async () => {
    await tieMatch('c-unknown', { table: 'supply_houses', id: 'h1', party: 'supply_house', personName: null }, 'Dana Whitlow')
    await tieMatch('c-unknown', { table: 'gc_companies', id: 'g1', party: 'trade', personName: null }, 'Ray Solis')
    expect(db.named.map((n) => n[3])).toEqual(['Dana Whitlow', 'Ray Solis'])
  })

  it('a paper that is no party’s has nobody to tie', async () => {
    expect(await readMatchPaper('d1')).toBeNull()
    db.listPerson = { contactId: 'c9', name: 'Dana Whitlow', email: 'dana@example.com', company: '' }
    expect(await readMatchPaper('d1')).toEqual({ contactId: 'c9', signerName: 'Dana Whitlow', signerEmail: 'dana@example.com' })
  })
})
