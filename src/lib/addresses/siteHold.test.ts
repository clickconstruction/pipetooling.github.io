import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { SITE_HOLD_WORDS, siteHoldWords, signedContactsForSite, unsignedForSite } from './siteHold'

// Every company here is made up.
const SITE = { address: '412 Larkspur Row', developmentId: 'dev-1' }
const doc = (contact: string, status: string, over: Record<string, unknown> = {}) => ({ party_contact_id: contact, status, site_development_id: 'dev-1', site_address_key: null, ...over })

describe('who has signed for a site', () => {
  it('is a contact with a signed or a received paper that names the development or its address', () => {
    const rows = [doc('c1', 'signed'), doc('c2', 'sent'), doc('c3', 'received', { site_development_id: null, site_address_key: '412 larkspur row' }), doc('c4', 'signed', { site_development_id: 'dev-2' }), doc('c5', 'signed', { site_development_id: null, site_address_key: null })]
    expect([...signedContactsForSite(rows, SITE)].sort()).toEqual(['c1', 'c3'])
  })
  it('a site with no development is its address alone', () => {
    const rows = [doc('c1', 'signed'), doc('c3', 'signed', { site_development_id: null, site_address_key: '412 larkspur row' })]
    expect([...signedContactsForSite(rows, { address: '412 Larkspur Row', developmentId: null })]).toEqual(['c3'])
  })
})

describe('the supply houses a send would reach that have not signed', () => {
  const houses = [
    { id: 'sh-1', name: 'Hill Country Supply (sample)' },
    { id: 'sh-2', name: 'Lone Star Pipe (sample)' },
    { id: 'sh-3', name: 'Cedar Park Plumbing Supply (sample)' },
  ]
  const contacts = new Map([
    ['sh-1', ['c1', 'c1b']],
    ['sh-2', ['c2']],
  ])
  it('a house signs through any contact that is the house, and a house with no contact has not signed', () => {
    expect(unsignedForSite(houses, contacts, new Set(['c1b'])).map((h) => h.id)).toEqual(['sh-2', 'sh-3'])
    expect(unsignedForSite(houses, contacts, new Set(['c1', 'c2'])).map((h) => h.id)).toEqual(['sh-3'])
    expect(unsignedForSite([], contacts, new Set())).toEqual([])
  })
})

describe('the warning’s words', () => {
  it('names the one company, or counts them and names up to three', () => {
    expect(siteHoldWords(['Lone Star Pipe (sample)'], 1)).toBe('Lone Star Pipe (sample) has not signed this site’s secrecy agreement.')
    expect(siteHoldWords(['A Supply', 'B Supply'], 5)).toBe('2 of 5 have not signed this site’s secrecy agreement. They are A Supply and B Supply.')
    expect(siteHoldWords(['A Supply', 'B Supply', 'C Supply'], 3)).toBe('3 of 3 have not signed this site’s secrecy agreement. They are A Supply, B Supply and C Supply.')
    expect(siteHoldWords(['A', 'B', 'C', 'D', 'E'], 6)).toBe('5 of 6 have not signed this site’s secrecy agreement. They are A, B, C and 2 more.')
    expect(siteHoldWords(['Only One'], 4)).toBe('1 of 4 has not signed this site’s secrecy agreement. It is Only One.')
    expect(siteHoldWords([], 3)).toBe('')
  })
  it('every sentence passes the plain-words rules, and the press is named as the person named it', () => {
    for (const w of [SITE_HOLD_WORDS.lead, SITE_HOLD_WORDS.still, SITE_HOLD_WORDS.askOffice, siteHoldWords(['A Supply', 'B Supply'], 5), siteHoldWords(['Lone Star Pipe'], 1)]) expect(plainWordsFailures(w)).toEqual([])
    expect(SITE_HOLD_WORDS.press).toBe('Send the NDA…')
  })
})
