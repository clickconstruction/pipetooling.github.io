import { describe, expect, it } from 'vitest'
import { emptyFormSchema, splitFormValuesForStorage, validateFormSchema, validateFormValues, type FormBox, type FormSchema } from './formSchema'
import { updateBox } from './formStudioState'
import {
  EMPTY_ADDRESS,
  addressIsEmpty,
  addressProblem,
  aheadOf,
  answerSource,
  answerSourceWords,
  boxOwner,
  composeAddress,
  detailName,
  detailOf,
  detailPatch,
  detailProblem,
  detailInputHints,
  detailProblems,
  formatPhone,
  knownDetails,
  ownerCounts,
  seedDetailValues,
  splitAddress,
  type AddressParts,
  type DetailBox,
} from './formDetails'
import { FIELD_KIND_GROUPS, fieldKind, placeKind, type FieldKindId } from './formKinds'
import { fillErrors, reviewRows } from './formFillState'

const PAGE = { width: 612, height: 792 }

function box(over: Partial<DetailBox>): FormBox {
  return { key: 'b', type: 'text', page: 1, rect: { x: 10, y: 10, w: 100, h: 14 }, order: 10, label: 'A box', ...over }
}

function schemaOf(boxes: FormBox[]): FormSchema {
  return { ...emptyFormSchema([PAGE]), boxes }
}

const QUARRY: AddressParts = { street: '410 Quarry Road', suite: 'Suite 2', city: 'Cedar Bend', state: 'TX', zip: '70012', country: 'United States' }

describe('a box and what it means', () => {
  it('reads a detail it knows and nothing else', () => {
    expect(detailOf(box({ detail: 'address' }))).toBe('address')
    expect(detailOf(box({}))).toBeNull()
    expect(detailOf(box({ detail: 'shoe_size' as never }))).toBeNull()
  })

  it('fills ahead by default, and never a sensitive box, a number, initials or a box that is not text', () => {
    expect(aheadOf(box({ detail: 'legal_name' }))).toBe('known')
    expect(aheadOf(box({ detail: 'legal_name', ahead: 'none' }))).toBe('none')
    expect(aheadOf(box({ detail: 'legal_name', sensitive: true }))).toBe('none')
    expect(aheadOf(box({ detail: 'number' }))).toBe('none')
    expect(aheadOf(box({ detail: 'initials' }))).toBe('none')
    expect(aheadOf(box({ detail: 'email', type: 'checkbox' }))).toBe('none')
    expect(aheadOf(box({}))).toBe('none')
  })

  it('sets and clears a detail through the studio’s own update', () => {
    const s = schemaOf([box({})])
    const set = updateBox(s, 'b', detailPatch('title', 'none'))
    expect(detailOf(set.boxes[0]!)).toBe('title')
    expect(aheadOf(set.boxes[0]!)).toBe('none')
    const cleared = updateBox(set, 'b', detailPatch(null))
    expect(detailOf(cleared.boxes[0]!)).toBeNull()
  })

  it('names every detail', () => {
    expect(detailName('address')).toBe('Mailing address')
    expect(detailName('signer_name')).toBe('Their name')
  })

  it('a box with a detail is still a box the schema kernel takes whole', () => {
    const s = schemaOf([box({ key: 'legal_name', detail: 'legal_name', required: true }), box({ key: 'number', detail: 'number', sensitive: true })])
    expect(validateFormSchema(s)).toEqual([])
    expect(validateFormValues(s, { legal_name: 'Harbor Line Supply Company, LLC', number: 'TX-448812' })).toEqual([])
    expect(validateFormValues(s, {}).map((e) => e.key)).toEqual(['legal_name'])
    // A sensitive number is kept out of the row, as every sensitive box is.
    expect(splitFormValuesForStorage(s, { legal_name: 'Harbor Line', number: 'TX-448812' })).toEqual({ values: { legal_name: 'Harbor Line' }, hints: { number: '8812' } })
  })
})

describe('a mailing address', () => {
  it('writes the block as the one line a record keeps', () => {
    expect(composeAddress(QUARRY)).toBe('410 Quarry Road, Suite 2, Cedar Bend, TX 70012')
    expect(composeAddress({ ...QUARRY, suite: '' })).toBe('410 Quarry Road, Cedar Bend, TX 70012')
    expect(composeAddress({ ...QUARRY, country: 'Canada', state: 'ON', zip: 'K1A 0B1' })).toBe('410 Quarry Road, Suite 2, Cedar Bend, ON K1A 0B1, Canada')
    expect(composeAddress(EMPTY_ADDRESS)).toBe('')
    expect(addressIsEmpty(EMPTY_ADDRESS)).toBe(true)
  })

  it('reads its own line back into the same block', () => {
    expect(splitAddress(composeAddress(QUARRY))).toEqual(QUARRY)
    expect(splitAddress(composeAddress({ ...QUARRY, suite: '' }))).toEqual({ ...QUARRY, suite: '' })
    expect(splitAddress('410 Quarry Road, Cedar Bend, tx 70012-1234')).toEqual({ ...QUARRY, suite: '', zip: '70012-1234' })
  })

  it('writes the same line again for another country', () => {
    for (const parts of [
      { ...QUARRY, state: 'ON', zip: 'K1A 0B1', country: 'Canada' },
      { ...QUARRY, suite: '', state: '', zip: 'LS1 4AP', country: 'United Kingdom' },
      { ...QUARRY, suite: '', state: '', zip: '', country: 'Mexico' },
    ]) {
      const line = composeAddress(parts)
      expect(composeAddress(splitAddress(line))).toBe(line)
      expect(splitAddress(line).country).toBe(parts.country)
    }
  })

  it('loses nothing of a line it cannot read', () => {
    expect(splitAddress('PO Box 12 Cedar Bend')).toEqual({ ...EMPTY_ADDRESS, street: 'PO Box 12 Cedar Bend' })
    expect(splitAddress('Cedar Bend, TX 70012').street).toBe('Cedar Bend, TX 70012')
    expect(splitAddress('')).toEqual(EMPTY_ADDRESS)
    expect(splitAddress(null)).toEqual(EMPTY_ADDRESS)
  })

  it('keeps a comma typed inside a part from moving the parts', () => {
    const typed = { ...QUARRY, street: '410 Quarry Road, rear' }
    expect(splitAddress(composeAddress(typed))).toEqual({ ...QUARRY, street: '410 Quarry Road rear' })
  })

  it('says what is still missing, one thing at a time', () => {
    expect(addressProblem(EMPTY_ADDRESS, false)).toBeNull()
    expect(addressProblem(EMPTY_ADDRESS, true)).toBe('Add the street.')
    expect(addressProblem({ ...QUARRY, city: '' }, true)).toBe('Add the city.')
    expect(addressProblem({ ...QUARRY, state: '' }, false)).toBe('Add the state.')
    expect(addressProblem({ ...QUARRY, zip: '700' }, false)).toBe('Add the ZIP, five digits.')
    expect(addressProblem(QUARRY, true)).toBeNull()
    expect(addressProblem({ ...QUARRY, state: '', zip: '', country: 'Mexico' }, true)).toBeNull()
    expect(addressProblem({ ...QUARRY, zip: '' }, true, 'es')).toBe('Agregue el código postal, cinco dígitos.')
  })
})

describe('a phone, an email and initials', () => {
  it('sets ten digits out as a phone and leaves the rest as typed', () => {
    expect(formatPhone('5125550142')).toBe('(512) 555-0142')
    expect(formatPhone('1 512 555 0142')).toBe('(512) 555-0142')
    expect(formatPhone('512.555.0142')).toBe('(512) 555-0142')
    expect(formatPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958')
    expect(formatPhone('555-0142')).toBe('555-0142')
    expect(formatPhone(null)).toBe('')
  })

  it('checks the shape of what was typed and never that it is empty', () => {
    expect(detailProblem(box({ detail: 'email' }), '')).toBeNull()
    expect(detailProblem(box({ detail: 'email' }), 'dana@harborline.example')).toBeNull()
    expect(detailProblem(box({ detail: 'email' }), 'dana at harborline')).toMatch(/email/)
    expect(detailProblem(box({ detail: 'phone' }), '555')).toMatch(/whole phone number/)
    expect(detailProblem(box({ detail: 'phone' }), '(512) 555-0142')).toBeNull()
    expect(detailProblem(box({ detail: 'initials' }), 'DW')).toBeNull()
    expect(detailProblem(box({ detail: 'initials' }), 'D')).toMatch(/initials/)
    expect(detailProblem(box({ detail: 'address' }), '410 Quarry Road')).toBe('Add the city.')
    expect(detailProblem(box({ detail: 'address' }), composeAddress(QUARRY))).toBeNull()
    expect(detailProblem(box({}), 'anything')).toBeNull()
    expect(detailProblem(box({ detail: 'legal_name' }), 'anything')).toBeNull()
  })

  it('lists every wrong answer by its box', () => {
    const s = schemaOf([box({ key: 'email', detail: 'email' }), box({ key: 'phone', detail: 'phone' }), box({ key: 'note' })])
    expect(Object.keys(detailProblems(s, { email: 'nope', phone: '(512) 555-0142', note: 'x' }))).toEqual(['email'])
  })
})

describe('filled in ahead', () => {
  const FACTS = {
    signerName: 'Dana Whitlow',
    signerTitle: 'Branch manager',
    signerEmail: 'dana@harborline.example',
    signingFor: null,
    partyName: 'Harbor Line Supply',
    partyAddress: '410 Quarry Road, Cedar Bend, TX 70012',
    partyPhone: '5125550100',
  }

  it('knows what the send window and the record know', () => {
    expect(knownDetails(FACTS)).toEqual({
      legal_name: 'Harbor Line Supply',
      company: 'Harbor Line Supply',
      signer_name: 'Dana Whitlow',
      title: 'Branch manager',
      email: 'dana@harborline.example',
      phone: '(512) 555-0100',
      address: '410 Quarry Road, Cedar Bend, TX 70012',
    })
    expect(knownDetails({ signingFor: 'Harbor Line Supply Company, LLC', partyName: 'Harbor Line Supply' }).legal_name).toBe('Harbor Line Supply Company, LLC')
    expect(knownDetails({})).toEqual({})
  })

  it('fills the signer’s empty boxes it may, and says which', () => {
    const s = schemaOf([
      box({ key: 'legal_name', detail: 'legal_name' }),
      box({ key: 'title', detail: 'title', ahead: 'none' }),
      box({ key: 'phone', detail: 'phone' }),
      box({ key: 'number', detail: 'number', sensitive: true }),
      box({ key: 'ours', detail: 'company', party: 'office' }),
      box({ key: 'note' }),
      box({ key: 'email', detail: 'email' }),
    ])
    const r = seedDetailValues(s, FACTS, { email: 'office@typed.example' })
    expect(r.values).toEqual({ legal_name: 'Harbor Line Supply', phone: '(512) 555-0100', email: 'office@typed.example' })
    expect(r.seeded).toEqual(['legal_name', 'phone'])
    // What it seeds is a submission the kernel takes.
    expect(validateFormValues(s, r.values)).toEqual([])
  })

  it('cuts a known value to the box’s length', () => {
    const s = schemaOf([box({ key: 'legal_name', detail: 'legal_name', maxLength: 6 })])
    expect(seedDetailValues(s, FACTS).values).toEqual({ legal_name: 'Harbor' })
  })
})

describe('what came back, beside what went', () => {
  it('reads each answer against what was sent', () => {
    expect(answerSource('Harbor Line Supply', 'Harbor Line Supply Company, LLC')).toBe('changed')
    expect(answerSource('Branch manager', ' Branch  manager ')).toBe('as_sent')
    expect(answerSource(undefined, '410 Quarry Road')).toBe('typed')
    expect(answerSource('(512) 555-0100', '')).toBe('empty')
    expect(answerSource(undefined, true)).toBe('typed')
    expect(answerSourceWords('changed')).toBe('they changed it')
  })
})

describe('whose a box is', () => {
  it('reads the signer, the office and printed words', () => {
    expect(boxOwner(box({}))).toBe('signer')
    expect(boxOwner(box({ party: 'office' }))).toBe('office')
    expect(boxOwner(box({ type: 'constant', text: 'Ours' }))).toBe('printed')
    expect(ownerCounts(schemaOf([box({ key: 'a' }), box({ key: 'b', party: 'office' }), box({ key: 'c' })]))).toEqual({ signer: 2, office: 1, printed: 0 })
  })
})

describe('the rail’s kinds', () => {
  const ALL: FieldKindId[] = FIELD_KIND_GROUPS.flatMap((g) => g.kinds.map((k) => k.id))

  it('every kind places boxes the schema kernel takes', () => {
    let s = emptyFormSchema([PAGE])
    for (const id of ALL) {
      const r = placeKind(s, id, 1, 'signer')
      expect(r.keys.length, id).toBe(id === 'signer_block' ? 4 : 1)
      s = r.schema
    }
    expect(validateFormSchema(s)).toEqual([])
    expect(new Set(s.boxes.map((b) => b.key)).size).toBe(s.boxes.length)
    expect(fieldKind('address').label).toBe('Mailing address')
  })

  it('a kind about the signer carries its detail, its Spanish and its help', () => {
    const { schema, keys } = placeKind(emptyFormSchema([PAGE]), 'address', 1, 'signer', { x: 72, y: 700 })
    const b = schema.boxes.find((x) => x.key === keys[0])!
    expect(detailOf(b)).toBe('address')
    expect(b).toMatchObject({ key: 'address', type: 'text', label: 'Mailing address', labelEs: 'Dirección postal', required: true, rect: { x: 72, y: 686, w: 320, h: 14 } })
    expect(b.help).toBeTruthy()
    expect(b.party).toBeUndefined()
  })

  it('a number is kept hidden and never filled ahead', () => {
    const { schema } = placeKind(emptyFormSchema([PAGE]), 'number', 1, 'signer')
    expect(schema.boxes[0]).toMatchObject({ sensitive: true })
    expect(aheadOf(schema.boxes[0]!)).toBe('none')
  })

  it('the signer’s block stacks four boxes down from the spot, in asking order', () => {
    const { schema, keys } = placeKind(emptyFormSchema([PAGE]), 'signer_block', 1, 'signer', { x: 72, y: 300 })
    expect(keys).toEqual(['signature', 'signer_name', 'title', 'date_signed'])
    const tops = keys.map((k) => {
      const r = schema.boxes.find((b) => b.key === k)!.rect
      return r.y + r.h
    })
    expect(tops).toEqual([...tops].sort((a, b) => b - a))
    expect(tops[0]).toBe(300)
    const orders = keys.map((k) => schema.boxes.find((b) => b.key === k)!.order)
    expect(orders).toEqual([...orders].sort((a, b) => a - b))
  })

  it('a box of ours is the office’s, and printed words belong to nobody’s turn', () => {
    const office = placeKind(emptyFormSchema([PAGE]), 'signature', 1, 'office')
    expect(office.schema.boxes[0]!.party).toBe('office')
    const printed = placeKind(emptyFormSchema([PAGE]), 'printed_words', 1, 'office')
    expect(printed.schema.boxes[0]!.party).toBeUndefined()
    expect(boxOwner(printed.schema.boxes[0]!)).toBe('printed')
  })

  it('a second box of a kind gets a key of its own, and a spot off the page is brought onto it', () => {
    const one = placeKind(emptyFormSchema([PAGE]), 'legal_name', 1, 'signer')
    const two = placeKind(one.schema, 'legal_name', 1, 'signer', { x: 600, y: 5 })
    expect(two.keys).toEqual(['legal_name_2'])
    const r = two.schema.boxes[1]!.rect
    expect(r.x + r.w).toBeLessThanOrEqual(PAGE.width)
    expect(r.y).toBeGreaterThanOrEqual(0)
  })
})

describe('what a browser is told about a box', () => {
  it('a phone and an email get their own keyboard and the browser’s own fill', () => {
    expect(detailInputHints(box({ detail: 'phone' }))).toEqual({ type: 'tel', inputMode: 'tel', autoComplete: 'tel' })
    expect(detailInputHints(box({ detail: 'email' }))).toEqual({ type: 'email', inputMode: 'email', autoComplete: 'email' })
    expect(detailInputHints(box({ detail: 'legal_name' })).autoComplete).toBe('organization')
    expect(detailInputHints(box({ detail: 'signer_name' })).autoComplete).toBe('name')
  })

  it('a plain box and a sensitive one are offered nothing', () => {
    expect(detailInputHints(box({})).autoComplete).toBe('off')
    expect(detailInputHints(box({ detail: 'number', sensitive: true })).autoComplete).toBe('off')
    expect(detailInputHints(box({ detail: 'email', sensitive: true }))).toEqual({ type: 'text', inputMode: 'text', autoComplete: 'off' })
  })
})

describe('check your answers', () => {
  const S: FormSchema = {
    ...schemaOf([
      box({ key: 'legal_name', order: 10, label: 'Legal name of the company', labelEs: 'Nombre legal de la empresa', detail: 'legal_name', required: true }),
      box({ key: 'address', order: 20, label: 'Mailing address', detail: 'address', required: true }),
      box({ key: 'phone', order: 30, label: 'Phone', detail: 'phone' }),
      box({ key: 'email', order: 40, label: 'Email', detail: 'email', required: true }),
      box({ key: 'number', order: 50, label: 'Number', detail: 'number', sensitive: true }),
      box({ key: 'may', order: 60, type: 'checkbox', label: 'I may sign for this company', required: true }),
      box({ key: 'cls_a', order: 70, type: 'checkbox', label: 'A company', group: 'cls' }),
      box({ key: 'cls_b', order: 71, type: 'checkbox', label: 'One person', group: 'cls' }),
      box({ key: 'signature', order: 80, type: 'signature', label: 'Signature' }),
      box({ key: 'date', order: 90, type: 'date', label: 'Date', dateMode: 'today' }),
      box({ key: 'ours', order: 95, type: 'constant', label: '', text: 'Tall Pine Plumbing (sample)' }),
    ]),
    groups: [{ key: 'cls', label: 'What signs', exactlyOne: true, required: true }],
  }

  it('lists what is answered and what is still needed, and never an empty line that may stay empty', () => {
    const rows = reviewRows(S, { legal_name: 'Harbor Line Supply Company, LLC', number: 'TX-448812', cls_b: true }, 'en')
    expect(rows).toEqual([
      { key: 'legal_name', label: 'Legal name of the company', value: 'Harbor Line Supply Company, LLC', missing: false },
      { key: 'address', label: 'Mailing address', value: '', missing: true },
      { key: 'email', label: 'Email', value: '', missing: true },
      { key: 'number', label: 'Number', value: '••-••••12', missing: false },
      { key: 'may', label: 'I may sign for this company', value: '', missing: true },
      { key: 'cls_b', label: 'What signs', value: 'One person', missing: false },
    ])
  })

  it('a set of tick boxes with none ticked is one line still needed, and a tick reads Yes', () => {
    const rows = reviewRows(S, { may: true }, 'es')
    expect(rows.find((r) => r.key === 'may')).toEqual({ key: 'may', label: 'I may sign for this company', value: 'Sí', missing: false })
    expect(rows.find((r) => r.label === 'What signs')).toEqual({ key: 'cls_a', label: 'What signs', value: '', missing: true })
    expect(rows.find((r) => r.key === 'legal_name')?.label).toBe('Nombre legal de la empresa')
  })

  it('a one-of set is one line: the member filled, or the set while it is still needed', () => {
    const tin: FormSchema = {
      ...schemaOf([box({ key: 'ssn', order: 10, type: 'digits', label: 'SSN', mask: '###-##-####', sensitive: true, oneOf: 'tin' }), box({ key: 'ein', order: 20, type: 'digits', label: 'EIN', mask: '##-#######', sensitive: true, oneOf: 'tin' })]),
      oneOfs: [{ key: 'tin', label: 'Taxpayer number', required: true }],
    }
    expect(reviewRows(tin, {}, 'en')).toEqual([{ key: 'ssn', label: 'Taxpayer number', value: '', missing: true }])
    expect(reviewRows(tin, { ein: '123456789' }, 'en')).toEqual([{ key: 'ein', label: 'EIN', value: '••-•••••89', missing: false }])
  })

  it('marks what must be filled and an answer whose shape is wrong', () => {
    const marks = fillErrors(S, { legal_name: 'Harbor Line', address: '410 Quarry Road', email: 'dana at harborline', may: true, cls_a: true })
    expect(marks.address).toBe('Add the city.')
    expect(marks.email).toMatch(/email/)
    expect(marks.legal_name).toBeUndefined()
    expect(Object.keys(fillErrors(S, { legal_name: 'Harbor Line', address: composeAddress(QUARRY), email: 'dana@harborline.example', may: true, cls_a: true }))).toEqual([])
    // What must be filled says so first.
    expect(fillErrors(S, { address: composeAddress(QUARRY), email: 'x@y.example', may: true, cls_a: true }).legal_name).toMatch(/required/)
  })
})
