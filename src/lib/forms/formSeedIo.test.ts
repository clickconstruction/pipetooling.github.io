/**
 * The write that fills a form in ahead (punch list #452): a signed paper is never touched, a value the row already
 * holds stays, and only empty lines are filled.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  row: null as null | { status: string; form_values: unknown },
  updates: [] as Array<Record<string, unknown>>,
  house: null as null | Record<string, unknown>,
  /** The database has no form_sent_values column yet: the write of it is refused. */
  noSentColumn: false,
}))
vi.mock('../supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'person_contract_documents' ? db.row : db.house, error: null }) }) }),
      update: (patch: Record<string, unknown>) => ({
        eq: async () => {
          if ('form_sent_values' in patch && db.noSentColumn) return { data: null, error: { code: 'PGRST204', message: "Could not find the 'form_sent_values' column" } }
          db.updates.push(patch)
          return { data: null, error: null }
        },
      }),
    }),
  },
}))

import { readPartyRecordFacts, readPersonRecordFacts, readSentValues, writeSeedValues } from './formSeedIo'

beforeEach(() => {
  db.row = { status: 'unsent', form_values: null }
  db.updates = []
  db.house = null
  db.noSentColumn = false
})

describe('writeSeedValues', () => {
  it('fills an unsent paper and answers how many lines it filled', async () => {
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply', title: 'Branch manager' })).toBe(2)
    // What the paper opens with is kept a second time, where no signing writes over it.
    expect(db.updates).toEqual([{ form_values: { legal_name: 'Harbor Line Supply', title: 'Branch manager' } }, { form_sent_values: { legal_name: 'Harbor Line Supply', title: 'Branch manager' } }])
  })

  it('a database with no column for what was sent still fills the paper in ahead', async () => {
    db.noSentColumn = true
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply' })).toBe(1)
    expect(db.updates).toEqual([{ form_values: { legal_name: 'Harbor Line Supply' } }])
  })

  it('a paper that never went out takes the lines as they stand now: a changed line is sent, an emptied one is emptied', async () => {
    // A press that wrote the row and then failed to send, and the office changed two lines before pressing again.
    db.row = { status: 'unsent', form_values: { legal_name: 'Harbor Line Supply', phone: '(512) 555-0100', job: 'Sample job' } }
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply Company, LLC' }, ['legal_name', 'phone', 'title'])).toBe(2)
    const now = { legal_name: 'Harbor Line Supply Company, LLC', job: 'Sample job' }
    expect(db.updates).toEqual([{ form_values: now }, { form_sent_values: now }])
    db.updates = []
    // Pressed again with nothing changed: nothing is written.
    db.row = { status: 'unsent', form_values: { legal_name: 'Harbor Line Supply Company, LLC', job: 'Sample job' } }
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply Company, LLC' }, ['legal_name', 'phone', 'title'])).toBe(0)
    expect(db.updates).toEqual([])
  })

  it('a paper already out keeps what it holds and fills only its empty lines', async () => {
    db.row = { status: 'sent', form_values: { legal_name: 'Harbor Line Supply Company, LLC', title: ' ', job: 'Sample job' } }
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply', title: 'Branch manager' })).toBe(1)
    const opened = { legal_name: 'Harbor Line Supply Company, LLC', title: 'Branch manager', job: 'Sample job' }
    expect(db.updates).toEqual([{ form_values: opened }, { form_sent_values: opened }])
  })

  it('never touches a signed paper, a paper that is gone, or a row with nothing to add', async () => {
    db.row = { status: 'signed', form_values: {} }
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply' })).toBe(0)
    db.row = null
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply' })).toBe(0)
    db.row = { status: 'sent', form_values: { legal_name: 'Kept' } }
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply' })).toBe(0)
    expect(await writeSeedValues('d1', {})).toBe(0)
    expect(db.updates).toEqual([])
  })
})

describe('readPartyRecordFacts', () => {
  it('reads a supply house’s name, address and phone, and answers nothing known for a row that is gone', async () => {
    db.house = { name: 'Harbor Line Supply', address: '410 Quarry Road, Cedar Bend, TX 70012', phone: '5125550100' }
    expect(await readPartyRecordFacts({ table: 'supply_houses', id: 'h1' })).toEqual({ partyName: 'Harbor Line Supply', partyAddress: '410 Quarry Road, Cedar Bend, TX 70012', partyPhone: '5125550100', partyEmail: null })
    db.house = null
    expect(await readPartyRecordFacts({ table: 'customers', id: 'c1' })).toEqual({ partyName: null, partyAddress: null, partyPhone: null, partyEmail: null })
  })

  it('reads a trade company’s own record, and a line it left empty is nothing known (punch list #439)', async () => {
    db.house = { name: 'Juniper Trenching', address: '88 Mill Road, Cedar Bend, TX 70012', phone: '5125550144', email: 'office@juniper.example' }
    expect(await readPartyRecordFacts({ table: 'gc_companies', id: 't1' })).toEqual({ partyName: 'Juniper Trenching', partyAddress: '88 Mill Road, Cedar Bend, TX 70012', partyPhone: '5125550144', partyEmail: 'office@juniper.example' })
    // The table keeps an empty line as '', which must never be filled in ahead as a value.
    db.house = { name: 'Juniper Trenching', address: '', phone: '', email: '' }
    expect(await readPartyRecordFacts({ table: 'gc_companies', id: 't1' })).toEqual({ partyName: 'Juniper Trenching', partyAddress: null, partyPhone: null, partyEmail: null })
  })
})

describe('readSentValues', () => {
  it('answers what the paper kept, and nothing for a paper that kept none', async () => {
    db.row = { status: 'signed', form_values: {}, form_sent_values: { legal_name: 'Harbor Line Supply' } } as never
    expect(await readSentValues('d1')).toEqual({ legal_name: 'Harbor Line Supply' })
    db.row = { status: 'signed', form_values: {} }
    expect(await readSentValues('d1')).toBeNull()
    db.row = null
    expect(await readSentValues('d1')).toBeNull()
  })
})

describe('readPersonRecordFacts', () => {
  it('answers the person’s own phone and email when the company they are kept with does not read', async () => {
    // The fake database here cannot answer the company read at all: the person's facts still come back.
    db.house = { phone: '512-555-0142', email: 'ray@example.com' }
    expect(await readPersonRecordFacts('p1')).toEqual({
      partyName: null,
      partyAddress: null,
      partyPhone: '512-555-0142',
      partyEmail: 'ray@example.com',
      rosterHolds: { person_name: true, person_phone: true, person_email: true },
    })
  })

  it('says what the person’s own row holds, for the boxes the signing page fills from it (finding 997)', async () => {
    db.house = { phone: null, email: 'ray@example.com' }
    expect((await readPersonRecordFacts('p1')).rosterHolds).toEqual({ person_name: true, person_phone: false, person_email: true })
    // A person the read does not find says nothing of the roster: the lines keep their words.
    db.house = null
    expect((await readPersonRecordFacts('p1')).rosterHolds).toBeUndefined()
  })
})
