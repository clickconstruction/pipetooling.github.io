import { describe, expect, it } from 'vitest'
import { emptyFormSchema, type FormSchema } from './formSchema'
import { placeKind } from './formKinds'
import { OFFER_NOTHING_NEW, hasOffer, offerBusinessTag, offerHeld, offerHeldWords, offerLead, offerPress, offerRows, offerVerdictWords, offerWrites, type OfferBusiness, type OfferParty, type OfferPerson } from './formOffer'

/** Every name, address and number here is made up. */
function form(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  for (const k of ['legal_name', 'signer_name', 'title', 'address', 'phone', 'email', 'number', 'signature'] as const) s = placeKind(s, k, 1, 'signer').schema
  return s
}

const ANSWERS = {
  legal_name: 'Harbor Line Supply Company, LLC',
  signer_name: 'Dana Whitlow',
  title: 'Branch manager',
  address: '410 Quarry Road, Suite 2, Cedar Bend, TX 70012',
  phone: '5125550142',
  email: 'Dana@HarborLine.example',
}

const HOUSE: OfferBusiness = { table: 'supply_houses', id: 'h1', name: 'Harbor Line Supply', address: null, phone: '(512) 555-0100', email: undefined }
const REP: OfferPerson = { table: 'supply_house_contacts', id: 'r1', name: 'Dana Whitlow', email: 'dana@harborline.example', phone: null, title: undefined }

function byKey(party: OfferParty, values: Record<string, string> = ANSWERS) {
  return Object.fromEntries(offerRows(form(), values, party).map((r) => [r.key, r]))
}

describe('their details beside our records', () => {
  it('a supply house and its rep: new, differs, same, and what stays on the paper', () => {
    const rows = byKey({ business: HOUSE, person: REP })
    expect(rows.address).toMatchObject({ label: 'Mailing address', theirs: '410 Quarry Road, Suite 2, Cedar Bend, TX 70012', ours: null, verdict: 'new', write: { table: 'supply_houses', id: 'h1', column: 'address', value: '410 Quarry Road, Suite 2, Cedar Bend, TX 70012' } })
    expect(rows.phone).toMatchObject({ label: 'Phone', theirs: '(512) 555-0142', ours: '(512) 555-0100', verdict: 'differs', write: { table: 'supply_houses', column: 'phone', value: '(512) 555-0142' } })
    expect(rows.email).toMatchObject({ label: 'Email of Dana Whitlow', verdict: 'same', write: null })
    // A rep's role is one of three jobs the app routes mail by: a title has no place there.
    expect(rows.title).toMatchObject({ label: 'Title of Dana Whitlow', verdict: 'stays', why: 'This kind of record keeps no title for a person.', write: null })
    expect(rows.legal_name).toMatchObject({ ours: 'Harbor Line Supply', verdict: 'stays', why: 'Our name for them does not change.', write: null })
    expect(rows.signer_name).toMatchObject({ label: 'Who signed', verdict: 'same' })
    expect(rows.number).toBeUndefined()
    expect(offerRows(form(), ANSWERS, { business: HOUSE, person: REP }).map((r) => r.key)).toEqual(['address', 'phone', 'email', 'title', 'legal_name', 'signer_name'])
  })

  it('a customer keeps no phone of its own: it goes to the person, or stays when no person is on file', () => {
    const customer: OfferBusiness = { table: 'customers', id: 'c1', name: 'Ridgeway Builders', address: '9 Mill Lane, Cedar Bend, TX 70012', phone: undefined, email: undefined }
    const person: OfferPerson = { table: 'customer_contact_persons', id: 'p1', name: 'Dana Whitlow', email: null, phone: null, title: undefined }
    const withPerson = byKey({ business: customer, person })
    expect(withPerson.phone).toMatchObject({ label: 'Phone of Dana Whitlow', verdict: 'new', write: { table: 'customer_contact_persons', id: 'p1', column: 'phone' } })
    expect(withPerson.email).toMatchObject({ verdict: 'new', write: { table: 'customer_contact_persons', column: 'email', value: 'Dana@HarborLine.example' } })
    expect(withPerson.address).toMatchObject({ verdict: 'differs', ours: '9 Mill Lane, Cedar Bend, TX 70012' })
    const alone = byKey({ business: customer, person: null })
    expect(alone.phone).toMatchObject({ verdict: 'stays', why: 'This record keeps no phone, and no person is on file to keep it with.', write: null })
    expect(alone.email).toMatchObject({ verdict: 'stays', why: 'No person is on file to keep it with.' })
    expect(alone.title).toMatchObject({ verdict: 'stays', why: 'No person is on file to keep it with.' })
  })

  it('a trade company’s person keeps a title, and the company an email of its own', () => {
    const company: OfferBusiness = { table: 'gc_companies', id: 'g1', name: 'Harbor Line Supply Company LLC', address: null, phone: null, email: null }
    const person: OfferPerson = { table: 'gc_company_people', id: 'gp1', name: 'Dana Whitlow', email: '', phone: undefined, title: '' }
    const rows = byKey({ business: company, person })
    expect(rows.title).toMatchObject({ verdict: 'new', write: { table: 'gc_company_people', id: 'gp1', column: 'role', value: 'Branch manager' } })
    expect(rows.phone).toMatchObject({ verdict: 'new', write: { table: 'gc_companies', column: 'phone' } })
    expect(rows.email).toMatchObject({ verdict: 'new', write: { table: 'gc_company_people', column: 'email' } })
    // The same name, punctuation aside, is the same.
    expect(rows.legal_name).toMatchObject({ verdict: 'same', why: null })
    expect(byKey({ business: company, person: null }).email).toMatchObject({ verdict: 'new', write: { table: 'gc_companies', column: 'email' } })
  })

  it('reads two spellings of one address, phone and email as the same', () => {
    const house: OfferBusiness = { ...HOUSE, address: '410 quarry road suite 2, Cedar Bend TX 70012', phone: '512.555.0142' }
    const rows = byKey({ business: house, person: REP })
    expect(rows.address?.verdict).toBe('same')
    expect(rows.phone?.verdict).toBe('same')
    expect(rows.email?.verdict).toBe('same')
  })

  it('someone on no list has no place for anything yet, and an empty answer is no line', () => {
    const rows = offerRows(form(), ANSWERS, { business: null, person: null })
    expect(rows.every((r) => r.verdict === 'stays' && r.write === null)).toBe(true)
    expect(hasOffer(rows)).toBe(true)
    expect(hasOffer(offerRows(form(), { legal_name: ' ' }, { business: HOUSE, person: null }))).toBe(false)
    expect(hasOffer(offerRows(form(), null, { business: HOUSE, person: null }))).toBe(false)
    expect(offerLead({ business: null, person: null })).toBe('They are on no list yet. Add them to a list, and their details can be kept there.')
    expect(offerLead({ business: HOUSE, person: REP })).toBe('This paper was sent to Harbor Line Supply, so that is the record. Nothing below is saved until you press.')
  })

  it('a box of ours and a sensitive box are never offered', () => {
    let s = emptyFormSchema([{ width: 612, height: 792 }])
    s = placeKind(s, 'address', 1, 'office').schema
    s = placeKind(s, 'number', 1, 'signer').schema
    expect(offerRows(s, { address: '1 Our Street, Cedar Bend, TX 70012', number: 'TX-448812' }, { business: HOUSE, person: null })).toEqual([])
  })
})

describe('the press', () => {
  const rows = offerRows(form(), ANSWERS, { business: HOUSE, person: REP })

  it('adds what is new, and holds a line that differs until someone picks', () => {
    expect(offerWrites(rows, {}).map((w) => w.column)).toEqual(['address'])
    expect(offerHeld(rows, {}).map((r) => r.key)).toEqual(['phone'])
    expect(offerPress(rows, {})).toMatchObject({ button: 'Add 1 detail · 1 differs ▸', dead: false })
    expect(offerHeldWords(1)).toBe('1 differs from ours. Press Keep ours or Use theirs on it.')
    expect(offerHeldWords(2)).toBe('2 differ from ours. Press Keep ours or Use theirs on each.')
  })

  it('Use theirs adds the line, and Keep ours settles it with no write', () => {
    expect(offerWrites(rows, { phone: 'theirs' }).map((w) => `${w.table}.${w.column}`)).toEqual(['supply_houses.address', 'supply_houses.phone'])
    expect(offerPress(rows, { phone: 'theirs' })).toMatchObject({ button: 'Add 2 details', dead: false })
    expect(offerWrites(rows, { phone: 'ours' }).map((w) => w.column)).toEqual(['address'])
    expect(offerHeld(rows, { phone: 'ours' })).toEqual([])
    expect(offerPress(rows, { phone: 'ours' }).button).toBe('Add 1 detail')
  })

  it('is dead when nothing is ready', () => {
    const same = offerRows(form(), { email: 'dana@harborline.example' }, { business: HOUSE, person: REP })
    expect(offerPress(same, {}).dead).toBe(true)
    expect(offerHeld(same, {})).toEqual([])
    expect(OFFER_NOTHING_NEW).toBe('Nothing new to add. Our record already has it, or it stays on the paper.')
    expect(offerVerdictWords('stays')).toBe('stays on the paper')
    expect(offerBusinessTag('gc_companies')).toBe('Trade company')
  })
})
