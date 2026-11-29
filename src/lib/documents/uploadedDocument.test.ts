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
import { UPLOADED_PACKET_NAME, documentCheck, nextPacketOrder, otherBookNames, uploadStepIndex } from './uploadedDocument'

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
