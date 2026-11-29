/**
 * The write that fills a form in ahead (punch list #452): a signed paper is never touched, a value the row already
 * holds stays, and only empty lines are filled.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  row: null as null | { status: string; form_values: unknown },
  updates: [] as Array<Record<string, unknown>>,
  house: null as null | Record<string, unknown>,
}))
vi.mock('../supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'person_contract_documents' ? db.row : db.house, error: null }) }) }),
      update: (patch: Record<string, unknown>) => ({
        eq: async () => {
          db.updates.push(patch)
          return { data: null, error: null }
        },
      }),
    }),
  },
}))

import { readPartyRecordFacts, writeSeedValues } from './formSeedIo'

beforeEach(() => {
  db.row = { status: 'unsent', form_values: null }
  db.updates = []
  db.house = null
})

describe('writeSeedValues', () => {
  it('fills an unsent paper and answers how many lines it filled', async () => {
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply', title: 'Branch manager' })).toBe(2)
    expect(db.updates).toEqual([{ form_values: { legal_name: 'Harbor Line Supply', title: 'Branch manager' } }])
  })

  it('a paper that never went out takes the lines as they stand now: a changed line is sent, an emptied one is emptied', async () => {
    // A press that wrote the row and then failed to send, and the office changed two lines before pressing again.
    db.row = { status: 'unsent', form_values: { legal_name: 'Harbor Line Supply', phone: '(512) 555-0100', job: 'Sample job' } }
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply Company, LLC' }, ['legal_name', 'phone', 'title'])).toBe(2)
    expect(db.updates).toEqual([{ form_values: { legal_name: 'Harbor Line Supply Company, LLC', job: 'Sample job' } }])
    db.updates = []
    // Pressed again with nothing changed: nothing is written.
    db.row = { status: 'unsent', form_values: { legal_name: 'Harbor Line Supply Company, LLC', job: 'Sample job' } }
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply Company, LLC' }, ['legal_name', 'phone', 'title'])).toBe(0)
    expect(db.updates).toEqual([])
  })

  it('a paper already out keeps what it holds and fills only its empty lines', async () => {
    db.row = { status: 'sent', form_values: { legal_name: 'Harbor Line Supply Company, LLC', title: ' ', job: 'Sample job' } }
    expect(await writeSeedValues('d1', { legal_name: 'Harbor Line Supply', title: 'Branch manager' })).toBe(1)
    expect(db.updates).toEqual([{ form_values: { legal_name: 'Harbor Line Supply Company, LLC', title: 'Branch manager', job: 'Sample job' } }])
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
})
