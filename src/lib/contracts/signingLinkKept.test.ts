// @vitest-environment jsdom
/**
 * A signing link kept by the tab that made it (finding 691): what is kept, for how long, and what drops it. Every id
 * and link here is made up.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { KEPT_LINKS_KEY, KEPT_LINKS_MAX, SHOW_CODE_AGAIN_LABEL, dropSigningLink, keepSigningLink, keptLinkBefore, keptLinksFrom, keptSigningLink, keptSigningLinkEntry, withKeptLink, withoutKeptLink } from './signingLinkKept'

const NOW = Date.parse('2026-11-30T20:14:00.000Z')
const DAY = 86400000
const link = (t: string): string => `https://app.example.com/contract/accept?t=${t}`

beforeEach(() => window.sessionStorage.clear())

describe('what a tab keeps', () => {
  it('is a paper’s newest link and when it was made', () => {
    const one = withKeptLink({}, 'd1', link('a'), NOW)
    expect(one).toEqual({ d1: { url: link('a'), madeAtMs: NOW } })
    expect(withKeptLink(one, 'd1', link('b'), NOW + 5000)).toEqual({ d1: { url: link('b'), madeAtMs: NOW + 5000 } })
  })

  it('keeps the first moment when the same link is shown again', () => {
    const one = withKeptLink({}, 'd1', link('a'), NOW)
    expect(withKeptLink(one, 'd1', link('a'), NOW + 60000).d1?.madeAtMs).toBe(NOW)
  })

  it('keeps nothing that is no signing link, and nothing for no paper', () => {
    expect(withKeptLink({}, 'd1', 'https://app.example.com/contract/code?c=abc', NOW)).toEqual({})
    expect(withKeptLink({}, '  ', link('a'), NOW)).toEqual({})
  })

  it('lets the oldest paper go when the tab holds too many', () => {
    let all = {}
    for (let i = 0; i <= KEPT_LINKS_MAX; i++) all = withKeptLink(all, `d${i}`, link(String(i)), NOW + i)
    expect(Object.keys(all)).toHaveLength(KEPT_LINKS_MAX)
    expect('d0' in all).toBe(false)
    expect(`d${KEPT_LINKS_MAX}` in all).toBe(true)
  })

  it('drops one paper’s link and leaves the rest', () => {
    const two = withKeptLink(withKeptLink({}, 'd1', link('a'), NOW), 'd2', link('b'), NOW)
    expect(Object.keys(withoutKeptLink(two, 'd1'))).toEqual(['d2'])
    expect(withoutKeptLink(two, 'nope')).toBe(two)
  })
})

describe('what a stored string holds', () => {
  it('is every link still inside its 14 days', () => {
    const raw = JSON.stringify({ fresh: { url: link('a'), madeAtMs: NOW - 13 * DAY }, old: { url: link('b'), madeAtMs: NOW - 15 * DAY } })
    expect(Object.keys(keptLinksFrom(raw, NOW))).toEqual(['fresh'])
  })

  it('is nothing for a string that is not one, and passes over a row that is malformed', () => {
    for (const raw of [null, '', 'not json', '[]', '7']) expect(keptLinksFrom(raw, NOW)).toEqual({})
    const raw = JSON.stringify({ good: { url: link('a'), madeAtMs: NOW }, noUrl: { madeAtMs: NOW }, elsewhere: { url: 'https://example.com/', madeAtMs: NOW }, ahead: { url: link('z'), madeAtMs: NOW + DAY } })
    expect(Object.keys(keptLinksFrom(raw, NOW))).toEqual(['good'])
  })
})

describe('the opened stamp from before the link (finding 709)', () => {
  const VIEWED = '2026-11-30T19:00:00.000Z'

  it('is kept beside the link, null for a paper never opened, and left out when it is not known', () => {
    expect(withKeptLink({}, 'd1', link('a'), NOW, VIEWED)).toEqual({ d1: { url: link('a'), madeAtMs: NOW, before: VIEWED } })
    expect(withKeptLink({}, 'd1', link('a'), NOW, null).d1).toEqual({ url: link('a'), madeAtMs: NOW, before: null })
    expect('before' in withKeptLink({}, 'd1', link('a'), NOW).d1!).toBe(false)
  })

  it('stays the first one learned while the link is the same, and goes with a new link', () => {
    const one = withKeptLink({}, 'd1', link('a'), NOW, null)
    // Shown again after the paper was opened: the stamp from before the link still stands.
    expect(withKeptLink(one, 'd1', link('a'), NOW + 60000, '2026-11-30T20:15:00.000Z').d1?.before).toBeNull()
    // A link kept with no stamp takes the first one it learns.
    expect(withKeptLink(withKeptLink({}, 'd1', link('a'), NOW), 'd1', link('a'), NOW + 5000, VIEWED).d1).toEqual({ url: link('a'), madeAtMs: NOW, before: VIEWED })
    expect(withKeptLink(one, 'd1', link('b'), NOW + 5000, VIEWED).d1).toEqual({ url: link('b'), madeAtMs: NOW + 5000, before: VIEWED })
  })

  it('reads back from the stored string, and a stamp that is neither words nor null is left out', () => {
    const raw = JSON.stringify({ a: { url: link('a'), madeAtMs: NOW, before: VIEWED }, b: { url: link('b'), madeAtMs: NOW, before: null }, c: { url: link('c'), madeAtMs: NOW, before: 7 }, d: { url: link('d'), madeAtMs: NOW } })
    const all = keptLinksFrom(raw, NOW)
    expect(all.a?.before).toBe(VIEWED)
    expect(all.b?.before).toBeNull()
    expect('before' in all.c!).toBe(false)
    expect('before' in all.d!).toBe(false)
  })

  it('is what the window is handed when the link is shown again', () => {
    // Kept with its stamp: that stamp, whatever the row reads now. A paper opened since then reads as opened.
    expect(keptLinkBefore({ url: link('a'), madeAtMs: NOW, before: null }, '2026-11-30T20:15:00.000Z')).toBeNull()
    expect(keptLinkBefore({ url: link('a'), madeAtMs: NOW, before: VIEWED }, undefined)).toBe(VIEWED)
    // Kept with none: a look after the link was made counts as one at this link, and one from before it does not.
    expect(keptLinkBefore({ url: link('a'), madeAtMs: NOW }, '2026-11-30T20:15:00.000Z')).toBeNull()
    expect(keptLinkBefore({ url: link('a'), madeAtMs: NOW }, VIEWED)).toBe(VIEWED)
    expect(keptLinkBefore({ url: link('a'), madeAtMs: NOW }, null)).toBeNull()
    expect(keptLinkBefore({ url: link('a'), madeAtMs: NOW }, 'not a time')).toBe('not a time')
    // The row could not be read: the window's own first read stands in.
    expect(keptLinkBefore({ url: link('a'), madeAtMs: NOW }, undefined)).toBeUndefined()
  })

  it('goes into this tab’s storage with the link', () => {
    keepSigningLink('d1', link('a'), VIEWED)
    expect(keptSigningLinkEntry('d1')).toMatchObject({ url: link('a'), before: VIEWED })
    keepSigningLink('d1', link('a'))
    expect(keptSigningLinkEntry('d1')?.before).toBe(VIEWED)
    expect(keptSigningLinkEntry('d9')).toBeNull()
    expect(keptSigningLinkEntry(null)).toBeNull()
  })
})

describe('this tab’s storage', () => {
  it('keeps a link, hands it back, and drops it', () => {
    expect(keptSigningLink('d1')).toBeNull()
    keepSigningLink('d1', link('a'))
    expect(keptSigningLink('d1')).toBe(link('a'))
    expect(keptSigningLink('d2')).toBeNull()
    expect(keptSigningLink(null)).toBeNull()
    expect(window.sessionStorage.getItem(KEPT_LINKS_KEY)).toContain('contract/accept')
    dropSigningLink('d1')
    expect(keptSigningLink('d1')).toBeNull()
  })

  it('is this tab’s alone: nothing is written where another tab or a later visit could read it', () => {
    keepSigningLink('d1', link('a'))
    expect(window.localStorage.getItem(KEPT_LINKS_KEY)).toBeNull()
  })

  it('names its press', () => {
    expect(SHOW_CODE_AGAIN_LABEL).toBe('Show the code again')
  })
})
