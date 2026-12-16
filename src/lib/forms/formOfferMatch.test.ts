/**
 * Someone on no list, matched to a record we keep (punch list #452): what is looked for, what counts as a match, the
 * order they are named in, and the words. Every name, address and number here is made up.
 */
import { describe, expect, it } from 'vitest'
import { emptyFormSchema, type FormSchema } from './formSchema'
import { placeKind } from './formKinds'
import { MATCH_LIMIT, emailKey, hasLookUps, matchLead, matchLine, matchLookUps, matchMoreWords, matchPress, matchedWords, offerMatches, phoneKey, type MatchCandidate } from './formOfferMatch'

function form(kinds: ReadonlyArray<'email' | 'phone' | 'legal_name' | 'number' | 'signature'>): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  for (const k of kinds) s = placeKind(s, k, 1, 'signer').schema
  return s
}

const REP: MatchCandidate = { table: 'supply_house_contacts', id: 'rep-1', party: 'supply_house', personName: 'Dana Whitlow', businessName: 'Harbor Line Supply', email: 'Dana@HarborLine.example', phone: '(512) 555-0142' }
const HOUSE: MatchCandidate = { table: 'supply_houses', id: 'house-1', party: 'supply_house', personName: null, businessName: 'Harbor Line Supply', phone: '512-555-0142' }
const CUSTOMER_PERSON: MatchCandidate = { table: 'customer_contact_persons', id: 'cp-1', party: 'customer', personName: 'Noor Haddad', businessName: 'Cedar Bend Homes', email: 'noor@cedarbend.example', phone: '5125550177' }
const TRADE: MatchCandidate = { table: 'gc_companies', id: 'gc-1', party: 'trade', personName: null, businessName: 'Quarry Electric', email: 'office@quarry.example', phone: '+1 512 555 0142' }

describe('what is looked for', () => {
  it('compares an email in small letters and a phone by its last ten digits', () => {
    expect(emailKey('  Dana@HarborLine.example ')).toBe('dana@harborline.example')
    expect(emailKey('not an address')).toBe('')
    expect(phoneKey('+1 (512) 555-0142')).toBe('5125550142')
    expect(phoneKey('555-0142')).toBe('')
  })

  it('takes what the signer wrote on the form first', () => {
    const look = matchLookUps(form(['email', 'phone', 'signature']), { email: 'Dana@HarborLine.example', phone: '(512) 555-0142' }, { signerEmail: 'sent-to@example.com' })
    expect(look).toEqual({ email: 'dana@harborline.example', phone: '5125550142' })
  })

  it('falls back to the address the paper went to and the mobile they gave', () => {
    const look = matchLookUps(form(['legal_name', 'signature']), { legal_name: 'Harbor Line Supply' }, { signerEmail: 'Dana@HarborLine.example', signerPhone: '512 555 0142' })
    expect(look).toEqual({ email: 'dana@harborline.example', phone: '5125550142' })
  })

  it('never uses a number kept hidden, and says when there is nothing to look for', () => {
    const look = matchLookUps(form(['number', 'signature']), { number: '5125550142' })
    expect(look).toEqual({ email: null, phone: null })
    expect(hasLookUps(look)).toBe(false)
    expect(hasLookUps({ email: null, phone: '5125550142' })).toBe(true)
  })
})

describe('what counts as a match', () => {
  const look = { email: 'dana@harborline.example', phone: '5125550142' }

  it('names an email match before a phone match, and a person before a company’s own row', () => {
    const found = offerMatches([TRADE, HOUSE, CUSTOMER_PERSON, REP], look)
    expect(found.map((m) => `${m.table}:${m.by}`)).toEqual(['supply_house_contacts:email', 'gc_companies:phone', 'supply_houses:phone'])
  })

  it('names a record once, by the first thing it matched on', () => {
    expect(offerMatches([REP, REP], look)).toHaveLength(1)
    expect(offerMatches([REP], look)[0]!.by).toBe('email')
    expect(offerMatches([REP], { email: null, phone: '5125550142' })[0]!.by).toBe('phone')
  })

  it('compares each candidate again, so a loose read never makes a match', () => {
    const near: MatchCandidate = { ...REP, id: 'rep-2', email: 'dana@harborline.example.org', phone: '512-555-0143' }
    expect(offerMatches([near, CUSTOMER_PERSON], look)).toEqual([])
    expect(offerMatches([REP], { email: null, phone: null })).toEqual([])
  })
})

describe('the words', () => {
  it('names whose email or phone it is, and where they are', () => {
    expect(matchLine({ ...REP, by: 'email' })).toBe('Their email is Dana Whitlow’s, at Harbor Line Supply, a supply house.')
    expect(matchLine({ ...HOUSE, by: 'phone' })).toBe('Their phone is the one on file for Harbor Line Supply, a supply house.')
    expect(matchLine({ ...CUSTOMER_PERSON, by: 'phone' })).toBe('Their phone is Noor Haddad’s, at Cedar Bend Homes, a customer.')
    expect(matchLine({ ...TRADE, by: 'email' })).toBe('Their email is the one on file for Quarry Electric, a trade company.')
  })

  it('the press names the act and where they go, and the toast says the paper came along', () => {
    expect(matchPress(REP)).toBe('Add to Harbor Line Supply')
    expect(matchedWords('Dana Whitlow', REP)).toBe('Dana Whitlow is with Harbor Line Supply now. This paper came with them.')
    expect(matchedWords('', REP)).toBe('They are with Harbor Line Supply now. This paper came with them.')
  })

  it('the lead counts the records, and more than the card names are said as a count', () => {
    expect(matchLead(1)).toBe('We may have them on file already. Nothing is tied until you press.')
    expect(matchLead(2)).toBe('2 records on file may be them. Nothing is tied until you press.')
    expect(matchMoreWords(MATCH_LIMIT)).toBe('')
    expect(matchMoreWords(MATCH_LIMIT + 1)).toBe('1 more record holds the same email or phone. Use Add to a list to pick one of them.')
    expect(matchMoreWords(MATCH_LIMIT + 2)).toBe('2 more records hold the same email or phone. Use Add to a list to pick one of them.')
  })
})
