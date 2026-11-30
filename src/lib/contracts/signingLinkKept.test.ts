// @vitest-environment jsdom
/**
 * A signing link kept by the tab that made it (finding 691): what is kept, for how long, and what drops it. Every id
 * and link here is made up.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { KEPT_LINKS_KEY, KEPT_LINKS_MAX, SHOW_CODE_AGAIN_LABEL, dropSigningLink, keepSigningLink, keptLinksFrom, keptSigningLink, withKeptLink, withoutKeptLink } from './signingLinkKept'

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
