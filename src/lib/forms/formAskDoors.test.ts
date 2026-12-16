/**
 * The other doors that send a form (punch list #452): which form a send fills in ahead, what the roster says of a
 * person, and how a roster person's door reads a form. Every name and number here is made up.
 */
import { describe, expect, it } from 'vitest'
import { emptyFormSchema, type FormBox, type FormSchema } from './formSchema'
import type { DetailBox } from './formDetails'
import { ROSTER_EMPTY_WORDS, ROSTER_FILLS_WORDS, askCovers, askLines, askValues, formAsksAbout, formHasAsk } from './formAsk'
import { askFormOfSend, personRecordFacts, rosterHoldsOf, siteAskFacts } from './formAskDoors'
import { placeKind } from './formKinds'

const BOOK = [
  { id: 'entry-words', document_name: 'Sub secrecy paper', form_template_id: null },
  { id: 'entry-form', document_name: 'Sub secrecy form', form_template_id: 'form-1' },
]
const fromBook = (id: string) => ({ kind: 'book' as const, appliedTemplateDocumentId: id, signingBodyHtml: null, signingBodyFormat: 'html', canonicalDocumentUrl: null })

describe('the form a send fills in ahead', () => {
  it('a pick that writes its row takes the form of the library entry it is written from', () => {
    expect(askFormOfSend({ again: false, plan: { kind: 'insert', source: fromBook('entry-form') }, row: null, book: BOOK })).toBe('form-1')
    expect(askFormOfSend({ again: false, plan: { kind: 'fill', docId: 'd1', source: fromBook('entry-form') }, row: { status: 'unsent' }, book: BOOK })).toBe('form-1')
  })

  it('a paper of words, and a pick written from a person’s own copy, fill nothing', () => {
    expect(askFormOfSend({ again: false, plan: { kind: 'insert', source: fromBook('entry-words') }, row: null, book: BOOK })).toBeNull()
    expect(askFormOfSend({ again: false, plan: { kind: 'insert', source: { kind: 'person', signingBodyHtml: '<p>Words</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } }, row: null, book: BOOK })).toBeNull()
    expect(askFormOfSend({ again: false, plan: { kind: 'no-content' }, row: null, book: BOOK })).toBeNull()
  })

  it('a copy that is written and has never gone out takes its own form, or its entry’s', () => {
    expect(askFormOfSend({ again: false, plan: { kind: 'reuse', docId: 'd1' }, row: { status: 'unsent', form_template_id: 'form-9' }, book: BOOK })).toBe('form-9')
    expect(askFormOfSend({ again: false, plan: null, row: { status: 'unsent', applied_contract_template_document_id: 'entry-form' }, book: BOOK })).toBe('form-1')
    expect(askFormOfSend({ again: false, plan: null, row: { status: 'unsent' }, book: BOOK })).toBeNull()
  })

  it('a copy that is out, a signed paper and a send again keep what they went with', () => {
    expect(askFormOfSend({ again: false, plan: null, row: { status: 'sent', form_template_id: 'form-1' }, book: BOOK })).toBeNull()
    expect(askFormOfSend({ again: false, plan: null, row: { status: 'signed', form_template_id: 'form-1' }, book: BOOK })).toBeNull()
    expect(askFormOfSend({ again: true, plan: { kind: 'reuse', docId: 'd1' }, row: { status: 'sent', form_template_id: 'form-1' }, book: BOOK })).toBeNull()
    expect(askFormOfSend({ again: false, plan: { kind: 'reuse', docId: 'd1' }, row: null, book: BOOK })).toBeNull()
  })
})

describe('what the roster says of a person', () => {
  it('is a phone and an email, and never a company or an address', () => {
    expect(personRecordFacts({ phone: ' 512-555-0142 ', email: 'ray@example.com' })).toEqual({ partyName: null, partyAddress: null, partyPhone: '512-555-0142', partyEmail: 'ray@example.com' })
    expect(personRecordFacts({ phone: '', email: null })).toEqual({ partyName: null, partyAddress: null, partyPhone: null, partyEmail: null })
    expect(personRecordFacts(null)).toEqual({ partyName: null, partyAddress: null, partyPhone: null, partyEmail: null })
  })
})

describe('a sub kept with a trade company', () => {
  const company = { name: 'Solis Mechanical LLC', address: '12 Mill Lane, Cedar Bend, TX 70012', phone: '512-555-0100', email: 'office@solis.example' }

  it('signs for it: its name and address are known, and its phone and email stand in where the person has none', () => {
    expect(personRecordFacts({ phone: '512-555-0142', email: null }, company)).toEqual({ partyName: 'Solis Mechanical LLC', partyAddress: '12 Mill Lane, Cedar Bend, TX 70012', partyPhone: '512-555-0142', partyEmail: 'office@solis.example' })
    expect(personRecordFacts(null, company).partyPhone).toBe('512-555-0100')
  })
})

describe('what a site’s ask knows of a company', () => {
  const record = { partyName: 'Tallgrass Supply Co.', partyAddress: '410 Quarry Road, Cedar Bend, TX 70012', partyPhone: '5125550100', partyEmail: null }

  it('is the company’s record and who signs for it, with no title and nothing of the site', () => {
    expect(siteAskFacts({ name: 'Tallgrass Supply', signer: { name: 'Lena Park', email: 'lena@tallgrass.example' } }, record)).toEqual({
      ...record,
      signerName: 'Lena Park',
      signerTitle: null,
      signerEmail: 'lena@tallgrass.example',
      signingFor: 'Tallgrass Supply',
    })
  })

  it('a record that did not read leaves the company’s name, and a sub listed under their own name signs for no business', () => {
    expect(siteAskFacts({ name: 'Tallgrass Supply', signer: { name: 'Lena Park', email: '' } }, null)).toMatchObject({ partyName: 'Tallgrass Supply', partyAddress: null, signerEmail: null })
    expect(siteAskFacts({ name: 'Ray Solis', signer: { name: 'ray solis', email: 'ray@example.com' } }, null).signingFor).toBeNull()
  })
})

function box(over: Partial<DetailBox>): FormBox {
  return { key: 'b', type: 'text', page: 1, rect: { x: 10, y: 10, w: 100, h: 14 }, order: 10, label: 'A box', ...over }
}

/**
 * A form with the signer's own details, placed from the Form Studio's rail. The rail sets **Their name**, **Phone** and
 * **Email** to be filled from the roster, so at a roster person's door those three are the roster's.
 */
function subForm(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  for (const k of ['signer_name', 'legal_name', 'title', 'address', 'phone', 'email', 'signature'] as const) s = placeKind(s, k, 1, 'signer').schema
  return s
}

/** A tax form as the library holds one: plain boxes and a box the roster fills, with nothing about the signer's company. */
function taxForm(): FormSchema {
  const s = emptyFormSchema([{ width: 612, height: 792 }])
  return { ...s, boxes: [box({ key: 'first', label: 'First name', prefill: 'person_name' }), box({ key: 'city', order: 20, label: 'City' })] }
}

describe('a roster person’s door', () => {
  const facts = { signerName: 'Ray Solis', signerTitle: 'Owner', signerEmail: 'ray@example.com', ...personRecordFacts({ phone: '5125550142', email: 'ray@example.com' }) }
  const door = { roster: true }

  it('fills the title from the window, and what the office types for the legal name and the address', () => {
    expect(askValues(subForm(), facts, {}, door)).toEqual({ title: 'Owner' })
    expect(askValues(subForm(), facts, { legal_name: 'Solis Mechanical LLC', address: '410 Quarry Road, Cedar Bend, TX 70012' }, door)).toEqual({
      title: 'Owner',
      legal_name: 'Solis Mechanical LLC',
      address: '410 Quarry Road, Cedar Bend, TX 70012',
    })
  })

  it('leaves a box the roster fills to the roster: never written, never covered, and its line says so', () => {
    expect(askValues(subForm(), facts, { signer_name: 'Somebody Else', phone: '5125550199' }, door)).toEqual({ title: 'Owner' })
    expect(askCovers(subForm(), door)).toEqual(['legal_name', 'title', 'address'])
    for (const key of ['signer_name', 'phone', 'email']) {
      const line = askLines(subForm(), {}, door).find((l) => l.key === key)!
      expect(line.canFill).toBe(false)
      expect(line.ahead).toBeNull()
      expect(line.words).toBe(ROSTER_FILLS_WORDS)
    }
  })

  it('says so when the person’s own row holds nothing for a box the roster would fill (finding 997)', () => {
    // The signing page fills from the person's row alone: a company's phone does not count, and a name always does.
    expect(rosterHoldsOf({ phone: ' ', email: 'ray@example.com' })).toEqual({ person_name: true, person_phone: false, person_email: true })
    expect(rosterHoldsOf(null)).toEqual({ person_name: true, person_phone: false, person_email: false })
    const lacks = { roster: true, holds: rosterHoldsOf({ phone: '', email: 'ray@example.com' }) }
    const words = (key: string) => askLines(subForm(), {}, lacks).find((l) => l.key === key)!
    expect(words('phone').words).toBe(ROSTER_EMPTY_WORDS)
    expect(words('email').words).toBe(ROSTER_FILLS_WORDS)
    expect(words('signer_name').words).toBe(ROSTER_FILLS_WORDS)
    // The line is still the roster's box: the office types nothing on it, and nothing is written for it.
    expect(words('phone').canFill).toBe(false)
    expect(askCovers(subForm(), lacks)).toEqual(['legal_name', 'title', 'address'])
    expect(askValues(subForm(), facts, { phone: '5125550199' }, lacks)).toEqual({ title: 'Owner' })
  })

  it('fills a phone and an email from the roster where the form’s builder turned the roster’s own fill off', () => {
    const s = subForm()
    const plain = { ...s, boxes: s.boxes.map((b) => (b.key === 'phone' || b.key === 'email' ? { ...b, prefill: undefined } : b)) }
    expect(askValues(plain, { ...facts, signerEmail: '' }, {}, door)).toEqual({ title: 'Owner', phone: '(512) 555-0142', email: 'ray@example.com' })
  })

  it('at an outside company’s door the same boxes are the office’s to fill, as they were', () => {
    expect(askCovers(subForm())).toEqual(['signer_name', 'legal_name', 'title', 'address', 'phone', 'email'])
    expect(askLines(subForm(), {}).find((l) => l.key === 'phone')!.canFill).toBe(true)
  })

  it('shows the ask for a form that asks about the signer, and not for a tax form', () => {
    expect(formAsksAbout(subForm(), door)).toBe(true)
    expect(formAsksAbout(taxForm(), door)).toBe(false)
    // The outside company's door keeps its own rule: any line the office may fill.
    expect(formHasAsk(taxForm())).toBe(true)
  })
})
