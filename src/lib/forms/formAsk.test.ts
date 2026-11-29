import { describe, expect, it } from 'vitest'
import { emptyFormSchema, validateFormValues, type FormBox, type FormSchema } from './formSchema'
import type { DetailBox } from './formDetails'
import { askCovers, askFoot, askHead, askLines, askValues, formHasAsk } from './formAsk'
import { placeKind } from './formKinds'

function box(over: Partial<DetailBox>): FormBox {
  return { key: 'b', type: 'text', page: 1, rect: { x: 10, y: 10, w: 100, h: 14 }, order: 10, label: 'A box', ...over }
}

function vendorForm(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  for (const k of ['legal_name', 'title', 'address', 'phone', 'email', 'number'] as const) s = placeKind(s, k, 1, 'signer').schema
  s = { ...s, boxes: [...s.boxes, box({ key: 'may', order: 900, type: 'checkbox', label: 'I may sign for this company', required: true })] }
  s = placeKind(s, 'signature', 1, 'signer').schema
  s = placeKind(s, 'date_signed', 1, 'signer').schema
  s = placeKind(s, 'signature', 1, 'office').schema
  s = placeKind(s, 'printed_words', 1, 'office').schema
  return s
}

const FACTS = {
  signerName: 'Dana Whitlow',
  signerTitle: 'Branch manager',
  signerEmail: 'dana@harborline.example',
  signingFor: 'Harbor Line Supply',
  partyName: 'Harbor Line Supply',
  partyAddress: null,
  partyPhone: '5125550100',
}

describe('the values a paper opens with', () => {
  it('fills what we know into the boxes set for it, and nothing into a number, a tick or a signature', () => {
    expect(askValues(vendorForm(), FACTS)).toEqual({ legal_name: 'Harbor Line Supply', title: 'Branch manager', phone: '(512) 555-0100', email: 'dana@harborline.example' })
  })

  it('what the office typed wins, and a line it emptied stays empty', () => {
    const v = askValues(vendorForm(), FACTS, { legal_name: '  Harbor Line Supply Company, LLC ', phone: '', address: '410 Quarry Road, Cedar Bend, TX 70012' })
    expect(v.legal_name).toBe('Harbor Line Supply Company, LLC')
    expect(v.phone).toBeUndefined()
    expect(v.address).toBe('410 Quarry Road, Cedar Bend, TX 70012')
  })

  it('covers every line the office may fill, and no other', () => {
    expect(askCovers(vendorForm())).toEqual(['legal_name', 'title', 'address', 'phone', 'email'])
  })

  it('never writes a box the office may not fill, whatever was typed for it', () => {
    const v = askValues(vendorForm(), FACTS, { number: 'TX-448812', may: 'yes', signature: 'Dana', signature_2: 'Us' })
    expect(v.number).toBeUndefined()
    expect(v.may).toBeUndefined()
    expect(v.signature).toBeUndefined()
    expect(Object.keys(v).sort()).toEqual(['email', 'legal_name', 'phone', 'title'])
  })

  it('a box set to nothing ahead is left for the signer, and the office can still type it', () => {
    const s = { ...vendorForm(), boxes: vendorForm().boxes.map((b) => (b.key === 'title' ? ({ ...b, ahead: 'none' } as FormBox) : b)) }
    expect(askValues(s, FACTS).title).toBeUndefined()
    expect(askValues(s, FACTS, { title: 'Owner' }).title).toBe('Owner')
  })

  it('what it writes is a submission the form takes, short of what must still be filled', () => {
    const s = vendorForm()
    const errs = validateFormValues({ ...s, boxes: s.boxes.filter((b) => b.party !== 'office') }, askValues(s, FACTS))
    expect(errs.every((e) => /required|checked/.test(e.message))).toBe(true)
  })
})

describe('what they will be asked', () => {
  it('lists the signer’s questions in asking order, with what is filled in and what they do', () => {
    const s = vendorForm()
    const lines = askLines(s, askValues(s, FACTS))
    expect(lines.map((l) => [l.label, l.ahead, l.must, l.canFill])).toEqual([
      ['Legal name of the company', 'Harbor Line Supply', true, true],
      ['Your title', 'Branch manager', true, true],
      ['Mailing address', null, true, true],
      ['Phone', '(512) 555-0100', false, true],
      ['Email', 'dana@harborline.example', true, true],
      ['Number', null, false, false],
      ['I may sign for this company', null, true, false],
      ['Signature', null, true, false],
    ])
    expect(lines.find((l) => l.label === 'Mailing address')?.words).toBe('Nothing on their record. They type it.')
    expect(lines.find((l) => l.label === 'Number')?.words).toBe('Kept hidden. They type it.')
    expect(lines.find((l) => l.label === 'Signature')?.words).toBe('They type or draw it.')
    expect(lines.find((l) => l.label === 'I may sign for this company')?.words).toBe('They tick it.')
    expect(askHead(lines)).toBe('What they will be asked · 8')
    expect(askFoot(lines)).toBe('Filled in ahead: 4 of 8. They can change each one.')
  })

  it('a set of tick boxes and a one-of set are one line each, and a rarely needed empty line is left out', () => {
    const s: FormSchema = {
      ...emptyFormSchema([{ width: 612, height: 792 }]),
      boxes: [
        box({ key: 'cls_a', order: 10, type: 'checkbox', label: 'A company', group: 'cls' }),
        box({ key: 'cls_b', order: 11, type: 'checkbox', label: 'One person', group: 'cls' }),
        box({ key: 'ssn', order: 20, type: 'digits', label: 'SSN', mask: '###-##-####', sensitive: true, oneOf: 'tin' }),
        box({ key: 'ein', order: 21, type: 'digits', label: 'EIN', mask: '##-#######', sensitive: true, oneOf: 'tin' }),
        box({ key: 'code', order: 30, label: 'Exempt code', advanced: true }),
      ],
      groups: [{ key: 'cls', label: 'What signs', exactlyOne: true, required: true }],
      oneOfs: [{ key: 'tin', label: 'Taxpayer number', required: true }],
    }
    expect(askLines(s, {}).map((l) => [l.label, l.must, l.words])).toEqual([
      ['What signs', true, 'They pick one.'],
      ['Taxpayer number', true, 'Kept hidden. They type it.'],
    ])
    expect(askFoot(askLines(s, {}))).toBe('Nothing is filled in ahead. An underlined line is yours to fill before it goes.')
    expect(formHasAsk(s)).toBe(false)
    expect(formHasAsk(vendorForm())).toBe(true)
    expect(askFoot([])).toBe('This form asks them nothing.')
  })
})
