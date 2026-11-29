/**
 * Upload a document (punch list #453): the check that reads a marked document back. It counts what is marked, says
 * whether a signature is placed, and holds the send for a document with nothing marked for them, a field that is not
 * right, no name, or the name of another paper. Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import { emptyFormSchema, type FormSchema } from '../forms/formSchema'
import { placeKind, type FieldKindId } from '../forms/formKinds'
import { detailOf } from '../forms/formDetails'
import { updateBox } from '../forms/formStudioState'
import { plainSentence } from '../valuesInPlace'
import { UPLOADED_PACKET_NAME, deleteDraftConfirm, documentCheck, nextPacketOrder, otherBookNames, uploadMarkOf, uploadStepIndex, uploadedLines, uploadedListOpens, withUploadMark, type UploadedRow } from './uploadedDocument'

const PAGE = { width: 612, height: 792 }
const plain = plainSentence
function marked(kinds: Array<[FieldKindId, 'signer' | 'office']>, pages = 2): FormSchema {
  let schema = emptyFormSchema(Array.from({ length: pages }, () => PAGE))
  kinds.forEach(([kind, party], i) => {
    schema = placeKind(schema, kind, 1, party, { x: 300, y: 100 + i * 40 }).schema
  })
  return schema
}
const read = (schema: FormSchema, over: Partial<Parameters<typeof documentCheck>[0]> = {}) => {
  const c = documentCheck({ schema, name: 'Site access agreement', ...over })
  return { ...c, lines: c.lines.map((l) => `${l.tone}: ${plain(l.text)}`) }
}

describe('documentCheck', () => {
  it('reads a marked document back: pages, places, what they must fill, and the signature', () => {
    const c = read(marked([['legal_name', 'signer'], ['address', 'signer'], ['signature', 'signer'], ['date_signed', 'signer']]))
    expect(c.lines).toEqual(['ok: 2 pages read, and each one draws.', 'ok: 4 places marked. They must fill 3 and can skip 0.', 'ok: A signature is placed on the page.'])
    expect(c.canSend).toBe(true)
    expect(c.places).toBe(4)
    // The date fills itself, so it is a place and is not asked.
    expect(c.asked).toBe(3)
  })

  it('counts what they can skip, and what is ours', () => {
    let schema = marked([['legal_name', 'signer'], ['phone', 'signer'], ['signature', 'signer'], ['signature', 'office']], 1)
    const phone = schema.boxes.find((b) => detailOf(b) === 'phone')!
    schema = updateBox(schema, phone.key, { required: false })
    expect(read(schema).lines).toEqual(['ok: 1 page read, and it draws.', 'ok: 4 places marked. They must fill 2 and can skip 1. 1 is ours, after they sign.', 'ok: A signature is placed on the page.'])
  })

  it('says a photo is read as a picture', () => {
    expect(read(marked([['signature', 'signer']], 1), { photo: true }).lines[1]).toBe('ok: This page is a photo. They read it as a picture, and can open it larger.')
  })

  it('holds a document with no place marked, and says nothing of a signature', () => {
    const c = read(marked([]))
    expect(c.lines).toEqual(['ok: 2 pages read, and each one draws.', 'hold: You have marked no place. There is nothing for them to fill in.'])
    expect(c.canSend).toBe(false)
  })

  it('holds a document whose every place is ours', () => {
    const c = read(marked([['signature', 'office']]))
    expect(c.lines[1]).toBe('hold: Every place you marked is ours. Mark at least one for them.')
    expect(c.canSend).toBe(false)
  })

  it('lets a document go with no signature on the page, and says the signature is still taken', () => {
    const c = read(marked([['legal_name', 'signer']]))
    expect(c.lines[2]).toBe('warn: You placed no signature on the page. They still sign at the end, and the record keeps it.')
    expect(c.canSend).toBe(true)
  })

  it('a signature of ours alone is not their signature', () => {
    const c = read(marked([['legal_name', 'signer'], ['signature', 'office']]))
    expect(c.lines[2]).toMatch(/^warn: You placed no signature/)
  })

  it('holds a field that is not right', () => {
    let schema = marked([['signature', 'signer']])
    // A digits box with no shape to hold: the schema's own check refuses it.
    schema = { ...schema, boxes: [...schema.boxes, { ...schema.boxes[0]!, key: 'count', type: 'digits' as const }] }
    const c = read(schema)
    expect(c.lines.slice(-1)[0]).toBe('hold: A field is not right yet. Go back to the marking and read the red lines.')
    expect(c.canSend).toBe(false)
  })

  it('holds a document with no name, and one named as another paper is, whatever its capitals', () => {
    const schema = marked([['signature', 'signer']])
    expect(read(schema, { name: '  ' }).lines.slice(-1)[0]).toBe('hold: This document has no name. Go back to the marking and type one.')
    const clash = read(schema, { bookNames: ['W-9', 'site ACCESS agreement '] })
    expect(clash.lines.slice(-1)[0]).toBe("hold: A paper named Site access agreement is already in the Contract library. Go back and change this document's name.")
    expect(clash.canSend).toBe(false)
    expect(read(schema, { bookNames: ['W-9'] }).canSend).toBe(true)
  })
})

describe('the Book and the packet', () => {
  it('names every paper but this form’s own entry', () => {
    const book = [
      { document_name: 'W-9', form_template_id: 'f-w9' },
      { document_name: 'Site access agreement', form_template_id: 'f-mine' },
      { document_name: 'Staff handbook', form_template_id: null },
    ]
    expect(otherBookNames(book, 'f-mine')).toEqual(['W-9', 'Staff handbook'])
  })

  it('sorts a new packet after every other', () => {
    expect(nextPacketOrder([])).toBe(0)
    expect(nextPacketOrder([{ sequence_order: 0 }, { sequence_order: 4 }, { sequence_order: 2 }])).toBe(5)
    expect(UPLOADED_PACKET_NAME).toBe('Uploaded documents')
  })

  it('stands the marking second on the strip and the check third', () => {
    expect(uploadStepIndex('mark')).toBe(1)
    expect(uploadStepIndex('check')).toBe(2)
    expect(uploadStepIndex('look')).toBe(2)
  })
})

describe('the upload mark', () => {
  it('rides on the schema beside its pages and boxes, and reads back', () => {
    const schema = withUploadMark(marked([['signature', 'signer']]), { file: 'IMG_2291.jpg', kind: 'photo' })
    expect(uploadMarkOf(schema)).toEqual({ file: 'IMG_2291.jpg', kind: 'photo' })
    expect(schema.boxes).toHaveLength(1)
    // An edit through the studio's own kernel keeps it.
    expect(uploadMarkOf(updateBox(schema, schema.boxes[0]!.key, { required: false }))).toEqual({ file: 'IMG_2291.jpg', kind: 'photo' })
  })

  it('a form with no mark, or a mark that is not one, is not an uploaded document', () => {
    expect(uploadMarkOf(marked([]))).toBeNull()
    expect(uploadMarkOf(null)).toBeNull()
    expect(uploadMarkOf({ ...marked([]), upload: 'yes' } as unknown as FormSchema)).toBeNull()
    expect(uploadMarkOf({ ...marked([]), upload: { file: 'a.pdf', kind: 'other' } } as unknown as FormSchema)).toEqual({ file: 'a.pdf', kind: 'pdf' })
  })
})

describe('uploadedLines', () => {
  const dayOf = (iso: string) => `day ${iso.slice(8, 10)}`
  const row = (id: string, name: string, schema: FormSchema, over: Partial<UploadedRow> = {}): UploadedRow => ({ id, name, status: 'draft', schema, page_count: schema.pages.length, created_at: '2026-11-20T15:00:00Z', ...over })
  const up = (schema: FormSchema, kind: 'pdf' | 'photo' = 'pdf') => withUploadMark(schema, { file: 'a.pdf', kind })
  const full = () => up(marked([['legal_name', 'signer'], ['signature', 'signer']]))
  const read = (input: Partial<Parameters<typeof uploadedLines>[0]>) => uploadedLines({ rows: [], copies: [], bookEntries: [], dayOf, ...input }).map((l) => ({ ...l, facts: plain(l.facts), sendHold: l.sendHold ? plain(l.sendHold) : null }))

  it('lists only forms that carry the mark, newest first, and never a retired one', () => {
    const lines = read({
      rows: [
        row('old', 'Older', full(), { created_at: '2026-11-12T15:00:00Z' }),
        row('studio', 'A Form Studio form', marked([['signature', 'signer']])),
        row('new', 'Newer', full(), { created_at: '2026-11-28T15:00:00Z' }),
        row('gone', 'Retired', full(), { status: 'retired' }),
      ],
    })
    expect(lines.map((l) => l.name)).toEqual(['Newer', 'Older'])
  })

  it('a draft that passes the check reads Ready to send, with its facts, and can be sent and deleted', () => {
    const [line] = read({ rows: [row('a', 'Site access agreement', full())] })
    expect(line).toEqual({ id: 'a', name: 'Site access agreement', facts: '2 pages, 2 places to fill in, uploaded day 20', chips: [{ tone: 'green', text: 'Ready to send' }], kept: false, canSend: true, sendHold: null, canDelete: true })
  })

  it('a draft with nothing marked reads Draft, says what holds it, and cannot be sent', () => {
    const [line] = read({ rows: [row('a', 'Crane day sign-off', up(marked([], 1), 'photo'))] })
    expect(line?.chips).toEqual([{ tone: 'grey', text: 'Draft' }])
    expect(line?.facts).toBe('1 page, a photo, 0 places to fill in, uploaded day 20')
    expect(line?.canSend).toBe(false)
    expect(line?.sendHold).toBe('You have marked no place. There is nothing for them to fill in.')
  })

  it('a kept document counts its copies: signed, out, and made but never sent', () => {
    const [line] = read({
      rows: [row('a', 'Vendor information sheet', full(), { status: 'published' })],
      bookEntries: [{ document_name: 'Vendor information sheet', form_template_id: 'a' }],
      copies: [
        { form_template_id: 'a', status: 'signed' },
        { form_template_id: 'a', status: 'signed' },
        { form_template_id: 'a', status: 'sent' },
        { form_template_id: 'a', status: 'unsent' },
        { form_template_id: 'other', status: 'signed' },
      ],
    })
    expect(line?.chips).toEqual([
      { tone: 'green', text: 'Signed by 2' },
      { tone: 'amber', text: 'Out with 1' },
      { tone: 'grey', text: '1 not sent' },
    ])
    expect(line?.kept).toBe(true)
    expect(line?.canSend).toBe(true)
    expect(line?.canDelete).toBe(false)
  })

  it('a kept document nobody was sent reads Ready to send and is not deleted from the list', () => {
    const [line] = read({ rows: [row('a', 'Site access agreement', full(), { status: 'published' })], bookEntries: [{ document_name: 'Site access agreement', form_template_id: 'a' }] })
    expect(line?.chips).toEqual([{ tone: 'green', text: 'Ready to send' }])
    expect(line?.canDelete).toBe(false)
  })

  it('a draft named as another paper is cannot be sent, and its own Book entry is no clash', () => {
    const rows = [row('a', 'W-9', full())]
    expect(read({ rows, bookEntries: [{ document_name: 'W-9', form_template_id: 'irs' }] })[0]?.sendHold).toBe("A paper named W-9 is already in the Contract library. Go back and change this document's name.")
    expect(read({ rows, bookEntries: [{ document_name: 'W-9', form_template_id: 'a' }] })[0]?.canSend).toBe(true)
  })

  it('the list opens by itself while a document still needs the office, and stays shut once all are out', () => {
    const open = uploadedLines({ rows: [row('a', 'A', full())], copies: [], bookEntries: [], dayOf })
    expect(uploadedListOpens(open)).toBe(true)
    const out = uploadedLines({ rows: [row('a', 'A', full(), { status: 'published' })], copies: [{ form_template_id: 'a', status: 'sent' }], bookEntries: [{ document_name: 'A', form_template_id: 'a' }], dayOf })
    expect(uploadedListOpens(out)).toBe(false)
    expect(uploadedListOpens([])).toBe(false)
  })

  it('asks before a draft is deleted, in words that name the act', () => {
    expect(deleteDraftConfirm('Site access agreement')).toEqual({ title: 'Delete Site access agreement?', message: 'The uploaded file and its marked places are removed. Nobody was sent this document. This cannot be undone.', confirmLabel: 'Delete document' })
  })
})
