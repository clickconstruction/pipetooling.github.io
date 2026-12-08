import { describe, expect, it } from 'vitest'
import { AGREEMENTS_SITE_KEYS_MAX } from './agreementsLedger'
import { SITE_LINK_ASK_MAX, SITE_LINK_WORDS, addressIsASiteLink, searchAsksASiteLink, siteLinkAnswer, siteLinkAsked, siteLinkCopiedWords, siteLinkRefusedHere, siteLinkUrl } from './siteLink'

describe('the link itself', () => {
  it('is the page, the tab and the id, and nothing of the site', () => {
    expect(siteLinkUrl('https://app.example.com', 'k7q2m9x4t3hd')).toBe('https://app.example.com/documents?tab=agreements&site=k7q2m9x4t3hd')
    expect(siteLinkUrl('https://app.example.com/', 'k7q2m9x4t3hd')).toBe('https://app.example.com/documents?tab=agreements&site=k7q2m9x4t3hd')
  })

  it('asks the database for whatever the address holds, and for nothing when it holds none', () => {
    expect(siteLinkAsked(' k7q2m9x4t3hd ')).toBe('k7q2m9x4t3hd')
    expect(siteLinkAsked('k7q2')).toBe('k7q2')
    expect(siteLinkAsked('x'.repeat(200))).toHaveLength(SITE_LINK_ASK_MAX)
    expect(siteLinkAsked('  ')).toBeNull()
    expect(siteLinkAsked(null)).toBeNull()
  })
})

describe('what an id opens', () => {
  const open = { state: 'open', address: '118 Old Quarry Trl, Sampleton, TX', keys: ['118 old quarry trail sampleton tx'], development: { id: 'd1', name: 'Old Quarry Ranch' }, secret: false }

  it('reads a site as Find by site picks it', () => {
    expect(siteLinkAnswer(open)).toEqual({ state: 'open', pick: { address: '118 Old Quarry Trl, Sampleton, TX', keys: ['118 old quarry trail sampleton tx'], development: { id: 'd1', name: 'Old Quarry Ranch' } }, secret: false })
    expect(siteLinkAnswer({ ...open, development: null, secret: true })).toMatchObject({ state: 'open', pick: { development: null }, secret: true })
  })

  it('keeps each key once and no more than one ask carries', () => {
    const many = Array.from({ length: AGREEMENTS_SITE_KEYS_MAX + 5 }, (_, i) => `key ${i}`)
    const answer = siteLinkAnswer({ ...open, keys: ['a', 'a', '', 7, ...many] })
    expect(answer.state === 'open' && answer.pick.keys).toHaveLength(AGREEMENTS_SITE_KEYS_MAX)
    expect(answer.state === 'open' && answer.pick.keys.slice(0, 2)).toEqual(['a', 'key 0'])
  })

  it('reads the two holds with nothing of the site', () => {
    expect(siteLinkAnswer({ state: 'not_yours', address: 'never read' })).toEqual({ state: 'not_yours' })
    expect(siteLinkAnswer({ state: 'owes_paper', address: 'never read' })).toEqual({ state: 'owes_paper' })
  })

  it('reads anything that is not a whole answer as an id that names no site', () => {
    for (const raw of [null, 'open', {}, { state: 'none' }, { state: 'open' }, { ...open, address: '  ' }, { ...open, keys: [] }, { ...open, keys: 'k' }, { state: 'other' }]) {
      expect(siteLinkAnswer(raw)).toEqual({ state: 'none' })
    }
  })
})

describe('the words', () => {
  it('says what the link holds after the press, and the reminder on a secret site', () => {
    expect(siteLinkCopiedWords(true, false)).toBe(SITE_LINK_WORDS.copied)
    expect(siteLinkCopiedWords(true, true)).toContain('Send nothing else about the site with it.')
    expect(siteLinkCopiedWords(false, false)).toBe(SITE_LINK_WORDS.shown)
    expect(siteLinkCopiedWords(false, true)).toContain('Send nothing else about the site with it.')
  })

  it('gives nothing away to a reader without the tab', () => {
    const all = Object.values(SITE_LINK_WORDS.notYours).join(' ')
    expect(all).not.toMatch(/site|address|secre/i)
  })
})

describe('a site’s link, read off an address alone', () => {
  it('the link the press makes is one the address kernel knows', () => {
    const url = new URL(siteLinkUrl('https://app.example.com', 'k7q2m9x4t3hd'))
    expect(addressIsASiteLink(url.pathname + url.search)).toBe(true)
    expect(searchAsksASiteLink(url.search)).toBe(true)
  })

  it('a login without the tab is refused on the page, whatever the id, and a login with it is not', () => {
    expect(siteLinkRefusedHere('?tab=agreements&site=k7q2m9x4t3hd', false)).toBe(true)
    expect(siteLinkRefusedHere('?tab=agreements&site=not-an-id', false)).toBe(true)
    expect(siteLinkRefusedHere('?tab=agreements&site=k7q2m9x4t3hd', true)).toBe(false)
  })

  it('an Agreements address with no id is not a link: such a login is shown the page as before', () => {
    expect(siteLinkRefusedHere('?tab=agreements', false)).toBe(false)
    expect(siteLinkRefusedHere('?tab=agreements&site=%20', false)).toBe(false)
    expect(siteLinkRefusedHere('?tab=jobs&site=k7q2m9x4t3hd', false)).toBe(false)
  })
})
