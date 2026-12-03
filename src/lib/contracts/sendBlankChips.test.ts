import { describe, expect, it } from 'vitest'
import { BLANK_HOLD_WORDS, SEND_WINDOW_SIGNER_BOXES } from './blankSendHold'
import { NO_ROW_GROUND, SEND_BLANK_WORDS, sendBlankChipSays, sendBlankChips, sendBlankHeldLine, withTypedSigner, type SendBlankGround } from './sendBlankChips'

const BODY = 'Between {company_name} and {signer_name}, {signer_title}, at {code_name}. Vendor: [Vendor legal name]. Again {signer_name}.'
const row = (values: Record<string, string>, siteNamed = true): SendBlankGround => ({ hasRow: true, values, facts: { siteNamed, addressCanPrint: false } })
const byKey = (chips: ReturnType<typeof sendBlankChips>, key: string) => chips.find((c) => c.kind === 'app' && c.blank.key === key)

describe('withTypedSigner', () => {
  it('lays a typed name over the row’s, and keeps the row’s when the box is empty', () => {
    expect(withTypedSigner({ signer_name: 'Kept Name' }, { name: '  Dana Example ', title: '' }).signer_name).toBe('Dana Example')
    expect(withTypedSigner({ signer_name: 'Kept Name' }, { name: '  ', title: '' }).signer_name).toBe('Kept Name')
  })

  it('reads the title from the box alone, so a cleared box clears it, as the send does', () => {
    expect(withTypedSigner({ signer_title: 'Owner' }, { name: '', title: ' Manager ' }).signer_title).toBe('Manager')
    expect('signer_title' in withTypedSigner({ signer_title: 'Owner' }, { name: '', title: '' })).toBe(false)
  })

  it('leaves the other values as they were read', () => {
    expect(withTypedSigner({ company_name: 'Example Co' }, { name: 'A', title: 'B' })).toEqual({ company_name: 'Example Co', signer_name: 'A', signer_title: 'B' })
  })
})

describe('sendBlankChips on a saved copy', () => {
  const chips = sendBlankChips(BODY, 'plain', row({ company_name: 'Example Plumbing LLC', code_name: 'Bluebird' }), { name: 'Dana Example', title: '' })

  it('gives each blank once, in the order it is first typed', () => {
    expect(chips.map((c) => c.label)).toEqual(['Our company’s name', 'The signer’s name', 'The signer’s title', 'The code name', 'Vendor legal name'])
  })

  it('sets a value against its blank with where it comes from', () => {
    expect(byKey(chips, 'company_name')).toMatchObject({ state: 'filled', value: 'Example Plumbing LLC', from: 'from Settings' })
    expect(byKey(chips, 'code_name')).toMatchObject({ state: 'filled', value: 'Bluebird', from: 'from the site' })
    expect(byKey(chips, 'signer_name')).toMatchObject({ state: 'filled', value: 'Dana Example', from: 'from the send' })
  })

  it('names the door of a blank with no value, in the hold’s own words', () => {
    expect(byKey(chips, 'signer_title')).toMatchObject({ state: 'empty', door: BLANK_HOLD_WORDS.typeIt(SEND_WINDOW_SIGNER_BOXES.title) })
  })

  it('reads a name in square brackets as a line nobody fills', () => {
    expect(chips[4]).toMatchObject({ kind: 'ruled', label: 'Vendor legal name' })
  })

  it('follows the boxes: a typed title fills its chip and nothing is held', () => {
    const typed = sendBlankChips(BODY, 'plain', row({ company_name: 'Example Plumbing LLC', code_name: 'Bluebird' }), { name: 'Dana Example', title: 'Owner' })
    expect(byKey(typed, 'signer_title')).toMatchObject({ state: 'filled', value: 'Owner' })
    expect(sendBlankHeldLine(typed)).toBeNull()
  })

  it('holds a site’s blank with no value, and says which door by whether the paper names a site', () => {
    const named = sendBlankChips('{code_name}', 'plain', row({}), { name: '', title: '' })
    expect(named[0]).toMatchObject({ state: 'empty' })
    const none = sendBlankChips('{code_name}', 'plain', row({}, false), { name: '', title: '' })
    expect(none[0]).toMatchObject({ state: 'empty', door: BLANK_HOLD_WORDS.noSite })
  })
})

describe('sendBlankChips on a send with no row yet', () => {
  const ground: SendBlankGround = { ...NO_ROW_GROUND, values: { company_name: 'Example Plumbing LLC' } }
  const chips = sendBlankChips(BODY, 'plain', ground, { name: 'Dana Example', title: '' })

  it('shows what is known now: the company’s from Settings and the signer’s from the boxes', () => {
    expect(byKey(chips, 'company_name')).toMatchObject({ state: 'filled', value: 'Example Plumbing LLC' })
    expect(byKey(chips, 'signer_name')).toMatchObject({ state: 'filled', value: 'Dana Example' })
    expect(byKey(chips, 'signer_title')).toMatchObject({ state: 'empty' })
  })

  it('says a site’s blank shows once the paper is made, and does not count it as held', () => {
    expect(byKey(chips, 'code_name')).toMatchObject({ state: 'later' })
    const onlySite = sendBlankChips('{code_name} {site_contact_name}', 'plain', NO_ROW_GROUND, { name: '', title: '' })
    expect(onlySite.every((c) => c.kind === 'app' && c.state === 'later')).toBe(true)
    expect(sendBlankHeldLine(onlySite)).toBeNull()
  })

  it('holds a company blank Settings has no value for', () => {
    const none = sendBlankChips('{company_name}', 'plain', NO_ROW_GROUND, { name: '', title: '' })
    expect(none[0]).toMatchObject({ state: 'empty', door: BLANK_HOLD_WORDS.onCompany })
  })
})

describe('the words', () => {
  it('counts the empty blanks beside the press', () => {
    const one = sendBlankChips('{signer_title}', 'plain', row({}), { name: '', title: '' })
    expect(sendBlankHeldLine(one)).toBe(`1 blank has no value yet. ${SEND_BLANK_WORDS.heldLead}`)
    const two = sendBlankChips('{signer_title} {company_name}', 'plain', row({}), { name: '', title: '' })
    expect(sendBlankHeldLine(two)).toBe(`2 blanks have no value yet. ${SEND_BLANK_WORDS.heldLead}`)
  })

  it('says nothing for a paper with no blank, or with ruled lines alone', () => {
    expect(sendBlankChips('Plain words.', 'plain', row({}), { name: '', title: '' })).toEqual([])
    expect(sendBlankHeldLine(sendBlankChips('[Vendor legal name]', 'plain', row({}), { name: '', title: '' }))).toBeNull()
  })

  it('says each chip as one sentence', () => {
    const chips = sendBlankChips(BODY, 'plain', row({ code_name: 'Bluebird' }), { name: 'Dana Example', title: '' })
    expect(sendBlankChipSays(byKey(chips, 'code_name')!)).toBe('The code name: Bluebird, from the site.')
    expect(sendBlankChipSays(byKey(chips, 'signer_title')!)).toBe(`The signer’s title: ${SEND_BLANK_WORDS.noValue}. ${BLANK_HOLD_WORDS.typeIt('Title')}`)
    expect(sendBlankChipSays(chips[4]!)).toBe(`Vendor legal name: ${SEND_BLANK_WORDS.byPen}.`)
  })
})
