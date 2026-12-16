/**
 * Assigning a packet (punch list #459, step 6): the assignment is recorded, each paper in use is made or filled, and
 * a template the packet holds is kept back. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TEMPLATE_TAG } from '../contracts/templateShelf'

const io = vi.hoisted(() => ({ writes: [] as Array<{ table: string; op: 'insert' | 'update'; row: Record<string, unknown>; id?: unknown }> }))

vi.mock('../supabase', () => ({
  supabase: {
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        io.writes.push({ table, op: 'insert', row })
        return Promise.resolve({ data: null, error: null })
      },
      update: (row: Record<string, unknown>) => ({
        eq: (_col: string, id: unknown) => {
          io.writes.push({ table, op: 'update', row, id })
          return Promise.resolve({ data: null, error: null })
        },
      }),
    }),
  },
}))

import { materializePacketForPerson, type PacketTemplateDoc } from './materializePacket'

const doc = (over: Partial<PacketTemplateDoc> & Pick<PacketTemplateDoc, 'id' | 'document_name'>): PacketTemplateDoc => ({ template_id: 'k1', book_body_html: '<p>Words.</p>', book_body_format: 'html', canonical_document_url: null, ...over })

const BOOK: PacketTemplateDoc[] = [
  doc({ id: 'b1', document_name: 'Safety rules', tags: [] }),
  doc({ id: 'b2', document_name: 'Agreement starting words', tags: ['subs', TEMPLATE_TAG] }),
  doc({ id: 'b3', document_name: 'Tool policy' }),
  doc({ id: 'b9', document_name: 'Yard rules', template_id: 'k2' }),
]

describe('materializePacketForPerson', () => {
  beforeEach(() => {
    io.writes = []
  })

  it('records the assignment and makes a copy of each paper in use, never of a template', async () => {
    const did = await materializePacketForPerson({ personName: 'Pat Lee', templateId: 'k1', templateDocs: BOOK, personDocs: [] })
    expect(did).toEqual({ handed: 2, kept: 1 })
    expect(io.writes[0]).toEqual({ table: 'person_contract_assignments', op: 'insert', row: { person_name: 'Pat Lee', template_id: 'k1' } })
    const made = io.writes.filter((w) => w.table === 'person_contract_documents')
    expect(made.map((w) => [w.op, w.row.document_name, w.row.applied_contract_template_document_id])).toEqual([
      ['insert', 'Safety rules', 'b1'],
      ['insert', 'Tool policy', 'b3'],
    ])
    expect(made.every((w) => w.row.status === 'unsent' && w.row.signing_body_html === '<p>Words.</p>')).toBe(true)
  })

  it('leaves a copy of the template the person already holds as it is', async () => {
    const held = { id: 'd7', person_name: 'Pat Lee', document_name: 'Agreement starting words', signing_body_html: null, lineage_version: 1 }
    await materializePacketForPerson({ personName: 'Pat Lee', templateId: 'k1', templateDocs: BOOK, personDocs: [held] })
    expect(io.writes.some((w) => w.id === 'd7')).toBe(false)
    expect(io.writes.some((w) => w.row.document_name === 'Agreement starting words')).toBe(false)
  })

  it('fills an empty copy of a paper in use from the book, as it always did', async () => {
    const empty = { id: 'd1', person_name: 'Pat Lee', document_name: 'Safety rules', signing_body_html: '  ', lineage_version: 2 }
    await materializePacketForPerson({ personName: 'Pat Lee', templateId: 'k1', templateDocs: BOOK, personDocs: [empty] })
    const filled = io.writes.find((w) => w.op === 'update')
    expect(filled).toMatchObject({ table: 'person_contract_documents', id: 'd1', row: { signing_body_html: '<p>Words.</p>', applied_contract_template_document_id: 'b1' } })
  })

  it('a packet of templates alone records the assignment and hands out nothing', async () => {
    const did = await materializePacketForPerson({ personName: 'Pat Lee', templateId: 'k1', templateDocs: [BOOK[1]!], personDocs: [] })
    expect(did).toEqual({ handed: 0, kept: 1 })
    expect(io.writes.map((w) => w.table)).toEqual(['person_contract_assignments'])
  })

  it('a read that leaves the tags out hands every paper out, as before', async () => {
    const did = await materializePacketForPerson({ personName: 'Pat Lee', templateId: 'k1', templateDocs: BOOK.map(({ tags: _tags, ...rest }) => rest), personDocs: [] })
    expect(did).toEqual({ handed: 3, kept: 0 })
  })
})
