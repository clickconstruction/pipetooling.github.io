/**
 * The same visitor of a link twice (punch list #416, part 4): the browser's mark, the rows an open and a try write,
 * the opens grouped into visitors, the answer read on the tab's side, and its words. Every address is from a range
 * kept for documents, and every name is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import {
  DOCUMENT_BUILDER_LINK_VISITORS_SHOWN,
  DOCUMENT_BUILDER_LINK_VISITOR_OPENS_SHOWN,
  DOCUMENT_BUILDER_LINK_VISITOR_WORDS as WORDS,
  documentBuilderLinkAlsoWords,
  documentBuilderLinkDetailsKey,
  documentBuilderLinkTriesWords,
  documentBuilderLinkTryRow,
  documentBuilderLinkVisitRow,
  documentBuilderLinkVisitor,
  documentBuilderLinkVisitorWords,
  documentBuilderLinkVisits,
  documentBuilderLinkVisitsCount,
  documentBuilderLinkVisitsFrom,
  groupDocumentBuilderLinkVisitors,
  type DocumentBuilderLinkOpenRead,
} from './linkVisitors'

const MARK_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const MARK_B = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const MAC_DEVICE = { language: 'en-US', timeZone: 'America/Phoenix', screen: '1728x1117', platform: 'MacIntel', touch: 'no' }
const PHONE_DEVICE = { language: 'en-US', timeZone: 'America/Phoenix', screen: '393x852', platform: 'iPhone', touch: 'yes' }
const open = (over: Partial<DocumentBuilderLinkOpenRead> = {}): DocumentBuilderLinkOpenRead => ({ at: '2026-11-21T21:02:00Z', viewer: 'outside', userId: null, name: null, ip: '203.0.113.7', agent: MAC, device: MAC_DEVICE, visitor: MARK_A, ...over })
const day = (iso: string) => `day ${iso.slice(5, 10)}`

describe('the browser’s mark', () => {
  it('is 16 to 64 letters, digits, dashes or underscores, and nothing else', () => {
    expect(documentBuilderLinkVisitor(MARK_A)).toBe(MARK_A)
    expect(documentBuilderLinkVisitor('Ab0_-Ab0_-Ab0_-Ab')).toBe('Ab0_-Ab0_-Ab0_-Ab')
    for (const bad of [null, undefined, 5, '', 'short', 'a'.repeat(65), `${MARK_A} `, 'aaaa aaaa aaaa aaaa', 'aaaaaaaaaaaaaaaa<script>']) expect(documentBuilderLinkVisitor(bad)).toBeNull()
  })

  it('is kept with the open of someone outside with no account, and with nobody else’s', () => {
    const input = { linkId: 'l1', viewer: 'outside' as const, userId: null, revision: 3, ip: '203.0.113.7', agent: MAC, device: MAC_DEVICE, visitor: MARK_A }
    expect(documentBuilderLinkVisitRow(input)).toMatchObject({ link_id: 'l1', viewer: 'outside', revision: 3, client_ip: '203.0.113.7', visitor: MARK_A, tried_closed: false })
    expect(documentBuilderLinkVisitRow({ ...input, visitor: 'not a mark' }).visitor).toBeNull()
    expect(documentBuilderLinkVisitRow({ ...input, viewer: 'staff', userId: 'u1' })).toMatchObject({ user_id: 'u1', visitor: null, client_ip: null })
    expect(documentBuilderLinkVisitRow({ ...input, viewer: 'preview' }).visitor).toBeNull()
  })

  it('a try at a closed link is a row that was shown nothing', () => {
    const row = documentBuilderLinkTryRow({ linkId: 'l1', viewer: 'outside', userId: null, ip: '203.0.113.7', agent: MAC, device: MAC_DEVICE, visitor: MARK_A })
    expect(row).toMatchObject({ link_id: 'l1', viewer: 'outside', revision: null, visitor: MARK_A, tried_closed: true, client_ip: '203.0.113.7' })
  })
})

describe('the opens grouped into visitors', () => {
  it('reads the same mark as one visitor, with how often and from when to when', () => {
    const got = groupDocumentBuilderLinkVisitors([open({ at: '2026-11-23T15:40:00Z' }), open({ at: '2026-11-21T21:18:00Z' }), open({ at: '2026-11-21T21:02:00Z' })])
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ kind: 'outside', match: 'mark', times: 3, firstAt: '2026-11-21T21:02:00Z', lastAt: '2026-11-23T15:40:00Z', browser: 'Chrome on Mac', timeZone: 'America/Phoenix', addresses: 1, ip: '203.0.113.7', marks: [MARK_A] })
    expect(got[0]?.opens.map((o) => o.at)).toEqual(['2026-11-23T15:40:00Z', '2026-11-21T21:18:00Z', '2026-11-21T21:02:00Z'])
  })

  it('one open is one visitor, with no reason to say why', () => {
    expect(groupDocumentBuilderLinkVisitors([open()])[0]).toMatchObject({ match: null, times: 1 })
  })

  it('joins a second mark, or no mark, on what looks like the same device', () => {
    // A private window: a new mark each time, the same phone.
    const twoMarks = groupDocumentBuilderLinkVisitors([open({ visitor: MARK_A, agent: PHONE, device: PHONE_DEVICE, ip: '198.51.100.24' }), open({ visitor: MARK_B, agent: PHONE, device: PHONE_DEVICE, ip: '198.51.100.80', at: '2026-11-24T22:12:00Z' })])
    expect(twoMarks).toHaveLength(1)
    expect(twoMarks[0]).toMatchObject({ match: 'details', times: 2, addresses: 2, ip: null, browser: 'Safari on iPhone', marks: [MARK_B, MARK_A] })
    // A browser that keeps no mark at all.
    const noMark = groupDocumentBuilderLinkVisitors([open({ visitor: null }), open({ visitor: null, at: '2026-11-22T14:00:00Z' })])
    expect(noMark).toHaveLength(1)
    expect(noMark[0]).toMatchObject({ match: 'details', times: 2, marks: [] })
    // A marked browser and the same device with the mark lost.
    expect(groupDocumentBuilderLinkVisitors([open(), open({ visitor: null, at: '2026-11-22T14:00:00Z' })])[0]).toMatchObject({ match: 'details', times: 2 })
  })

  it('keeps apart two devices, and a browser that says too little to go by', () => {
    expect(groupDocumentBuilderLinkVisitors([open({ visitor: null }), open({ visitor: null, agent: PHONE, device: PHONE_DEVICE })])).toHaveLength(2)
    expect(groupDocumentBuilderLinkVisitors([open({ visitor: null }), open({ visitor: null, device: { ...MAC_DEVICE, screen: '1440x900' } })])).toHaveLength(2)
    // No screen, or neither language nor time zone: such an open is its own visitor.
    const thin = { language: 'en-US', timeZone: 'America/Phoenix' }
    expect(documentBuilderLinkDetailsKey({ agent: MAC, device: thin })).toBe('')
    expect(documentBuilderLinkDetailsKey({ agent: MAC, device: { screen: '1728x1117' } })).toBe('')
    expect(documentBuilderLinkDetailsKey({ agent: null, device: MAC_DEVICE })).toBe('')
    expect(groupDocumentBuilderLinkVisitors([open({ visitor: null, device: thin }), open({ visitor: null, device: thin })])).toHaveLength(2)
    // A browser update changes its long name and not the words kept of it, so the visitor stays one.
    expect(documentBuilderLinkDetailsKey({ agent: MAC, device: MAC_DEVICE })).toBe(documentBuilderLinkDetailsKey({ agent: MAC.replace('131.0.0.0', '132.0.0.0'), device: MAC_DEVICE }))
  })

  it('reads an account as one visitor by the account, with no mark, address or browser', () => {
    const got = groupDocumentBuilderLinkVisitors([
      open({ viewer: 'staff', userId: 'u1', name: 'ZZ Test Dana Dev', visitor: null, ip: null, agent: null, device: {} }),
      open({ viewer: 'staff', userId: 'u1', name: 'ZZ Test Dana Dev', visitor: null, ip: null, agent: null, device: {}, at: '2026-11-22T20:05:00Z' }),
      open({ viewer: 'staff', userId: 'u2', name: null, visitor: null, ip: null, agent: null, device: {} }),
      open({ viewer: 'preview', visitor: null }),
    ])
    expect(got.map((v) => [v.kind, v.name, v.times, v.match])).toEqual([
      ['account', 'ZZ Test Dana Dev', 2, null],
      ['account', null, 1, null],
      ['preview', null, 1, null],
    ])
    expect(got.every((v) => v.kind === 'outside' || (v.browser === '' && v.ip === null && v.addresses === 0 && v.marks.length === 0))).toBe(true)
    // An account's open on a phone someone outside also used is never joined to theirs.
    expect(groupDocumentBuilderLinkVisitors([open({ viewer: 'staff', userId: 'u1', visitor: null }), open({ visitor: null })])).toHaveLength(2)
  })

  it('lists the newest visitor first, and hands the tab no mark', () => {
    const grouped = groupDocumentBuilderLinkVisitors([open({ at: '2026-11-21T21:02:00Z' }), open({ visitor: MARK_B, agent: PHONE, device: PHONE_DEVICE, at: '2026-11-24T22:12:00Z' })])
    expect(grouped.map((v) => v.browser)).toEqual(['Safari on iPhone', 'Chrome on Mac'])
    const visits = documentBuilderLinkVisits(grouped, 2, 2, { count: 2, lastAt: '2026-11-25T15:00:00Z' })
    expect(JSON.stringify(visits)).not.toContain(MARK_A)
    expect(JSON.stringify(visits)).not.toContain(MARK_B)
    expect(visits).toMatchObject({ visitorsTotal: 2, opensRead: 2, opensTotal: 2, tries: { count: 2, lastAt: '2026-11-25T15:00:00Z' } })
    expect(documentBuilderLinkVisits(grouped, 2, 2, { count: 0, lastAt: '' }).tries).toBeNull()
  })

  it('cuts a long list to what the tab shows, and says how many there were', () => {
    const many = Array.from({ length: 40 }, (_, i) => open({ visitor: null, device: { ...MAC_DEVICE, screen: `${1000 + i}x800` }, at: `2026-11-21T${String(10 + (i % 10)).padStart(2, '0')}:00:${String(i).padStart(2, '0')}Z` }))
    const visits = documentBuilderLinkVisits(groupDocumentBuilderLinkVisitors(many), 40, 900, null)
    expect(visits.visitors).toHaveLength(DOCUMENT_BUILDER_LINK_VISITORS_SHOWN)
    expect(visits).toMatchObject({ visitorsTotal: 40, opensRead: 40, opensTotal: 900 })
    const often = groupDocumentBuilderLinkVisitors(Array.from({ length: 30 }, (_, i) => open({ at: `2026-11-21T10:00:${String(i).padStart(2, '0')}Z` })))
    expect(often[0]?.times).toBe(30)
    expect(often[0]?.opens).toHaveLength(DOCUMENT_BUILDER_LINK_VISITOR_OPENS_SHOWN)
  })
})

describe('the answer, read on the tab’s side', () => {
  const answer = () => JSON.parse(JSON.stringify(documentBuilderLinkVisits(groupDocumentBuilderLinkVisitors([open({ at: '2026-11-23T15:40:00Z' }), open()]), 2, 2, { count: 1, lastAt: '2026-11-25T15:00:00Z' })))

  it('reads what the function hands', () => {
    const got = documentBuilderLinkVisitsFrom(answer())
    expect(got).toMatchObject({ visitorsTotal: 1, opensRead: 2, opensTotal: 2, tries: { count: 1, lastAt: '2026-11-25T15:00:00Z' } })
    expect(got?.visitors[0]).toMatchObject({ kind: 'outside', match: 'mark', times: 2, browser: 'Chrome on Mac' })
  })

  it('reads nothing from an older function, and never half a visitor', () => {
    for (const raw of [undefined, null, 'visits', [], {}, { visitors: 'many' }]) expect(documentBuilderLinkVisitsFrom(raw)).toBeNull()
    const got = documentBuilderLinkVisitsFrom({ visitors: [null, {}, { times: 2, firstAt: '', lastAt: 'x' }, { times: 0, firstAt: 'a', lastAt: 'b' }, { times: 2, firstAt: '2026-11-21T21:02:00Z', lastAt: '2026-11-23T15:40:00Z', kind: 'robot', match: 'guess', also: [{ kind: 'sheet', job: ' ' }, { kind: 'sheet', job: 'ZZ Test job two' }, { kind: 'file' }] }], tries: { count: 0, lastAt: 'x' } })
    expect(got?.visitors).toHaveLength(1)
    expect(got?.visitors[0]).toMatchObject({ kind: 'outside', match: null, times: 2, also: [{ kind: 'sheet', job: 'ZZ Test job two' }] })
    expect(got?.tries).toBeNull()
    expect(got).toMatchObject({ visitorsTotal: 1, opensRead: 2, opensTotal: 2 })
  })
})

describe('the words', () => {
  const [marked] = groupDocumentBuilderLinkVisitors([open({ at: '2026-11-23T15:40:00Z' }), open()])
  const [like] = groupDocumentBuilderLinkVisitors([open({ visitor: MARK_A, agent: PHONE, device: PHONE_DEVICE, ip: '198.51.100.24' }), open({ visitor: MARK_B, agent: PHONE, device: PHONE_DEVICE, ip: '198.51.100.80', at: '2026-11-24T22:12:00Z' })])
  const [account] = groupDocumentBuilderLinkVisitors([open({ viewer: 'staff', userId: 'u1', name: 'ZZ Test Dana Dev', visitor: null, ip: null, agent: null, device: {} })])

  it('say who, how often, when, and why several opens read as one', () => {
    expect(documentBuilderLinkVisitorWords(marked!, day)).toEqual({ who: 'Someone with no account', times: '2 times', firstDay: 'day 11-21', lastDay: 'day 11-23', chip: { tone: 'same', words: 'Same browser' }, detail: '203.0.113.7 · Chrome on Mac · America/Phoenix' })
    expect(documentBuilderLinkVisitorWords(like!, day)).toMatchObject({ chip: { tone: 'like', words: 'Looks like the same device' }, detail: 'from 2 addresses · Safari on iPhone · America/Phoenix' })
    expect(documentBuilderLinkVisitorWords(account!, day)).toEqual({ who: 'ZZ Test Dana Dev', times: '1 time', firstDay: 'day 11-21', lastDay: 'day 11-21', chip: { tone: 'account', words: 'Has an account' }, detail: '' })
    expect(documentBuilderLinkVisitorWords({ ...account!, name: null }, day).who).toBe('Someone signed in')
    expect(documentBuilderLinkVisitorWords({ ...account!, kind: 'preview' }, day)).toMatchObject({ who: "The office's preview", chip: null })
    expect(documentBuilderLinkVisitorWords(groupDocumentBuilderLinkVisitors([open()])[0]!, day).chip).toBeNull()
  })

  it('say what else a browser opened, once each', () => {
    const name = (key: string) => (key === 'sub-nda' ? 'Sub NDA' : key)
    expect(documentBuilderLinkAlsoWords([], name)).toBe('')
    expect(documentBuilderLinkAlsoWords([{ kind: 'sheet', job: 'ZZ Test job two' }], name)).toBe('This browser also opened the sheet for ZZ Test job two.')
    expect(documentBuilderLinkAlsoWords([{ kind: 'sheet', job: 'ZZ Test job two' }, { kind: 'builder', builder: 'sub-nda' }, { kind: 'sheet', job: 'ZZ Test job two' }, { kind: 'sheet', job: 'ZZ Test job three' }], name)).toBe(
      'This browser also opened the sheet for ZZ Test job two, the Sub NDA builder and the sheet for ZZ Test job three.',
    )
  })

  it('count the visitors and the opens, and say when not every open was grouped', () => {
    const visits = documentBuilderLinkVisits(groupDocumentBuilderLinkVisitors([open({ at: '2026-11-23T15:40:00Z' }), open()]), 2, 2, null)
    expect(documentBuilderLinkVisitsCount(visits)).toEqual({ visitors: '1 visitor', opens: '2 opens', partial: '' })
    expect(documentBuilderLinkVisitsCount({ ...visits, opensRead: 500, opensTotal: 812, visitorsTotal: 3 })).toEqual({ visitors: '3 visitors', opens: '812 opens', partial: 'Grouped from the newest 500 opens.' })
    expect(documentBuilderLinkVisitsCount({ ...visits, visitorsTotal: 44 }).partial).toBe('The newest 1 visitors are below.')
    expect(documentBuilderLinkTriesWords({ count: 2, lastAt: '2026-11-25T15:00:00Z' }, day)).toEqual({ times: '2 times', lastDay: 'day 11-25' })
  })

  it('read in plain words', () => {
    const lines = [WORDS.show, WORDS.hide, WORDS.same, WORDS.like, WORDS.triesFine, WORDS.noted, 'This browser also opened the sheet for a job and the Sub NDA builder.', 'Grouped from the newest 500 opens.', 'Looks like the same device', 'Same browser']
    expect(lines.flatMap((t) => plainWordsFailures(t))).toEqual([])
  })
})
