/**
 * Documents → Agreements, sending a paper from the tab: which Book papers the paper step offers, what a typed word
 * keeps, and who can be picked. Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import { BUILT_PAPER_SEND_WORDS, KEEPS_THE_KEYBOARD, SEND_A_PAPER_WORDS, builtPaperSendRefusal, isBuiltPaperName, papersMatching, sendablePapers, sendRoster, sendRosterNames, sendRosterWithCompanies, signedDayYmd } from './agreementsSend'
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import { plainWordsFailures } from '../plainWords'
import { quickSendNoContentWords, quickSendPickPlan, type QuickSendPersonRow } from '../contractsQuickSend'

const bookRow = (over: Record<string, unknown>) => ({
  id: 'b1',
  document_name: 'Subcontractor Handbook',
  book_body_html: '<p>Rules</p>',
  book_body_format: 'html',
  canonical_document_url: null,
  form_template_id: null,
  book_version_date: null,
  updated_at: '2026-10-01T00:00:00Z',
  audience: 'sub',
  flow_kind: null,
  ...over,
})

describe('sendablePapers', () => {
  it('offers one entry per named paper, and leaves out the customer’s contracts and the flows’ papers', () => {
    const papers = sendablePapers([
      bookRow({}),
      bookRow({ id: 'b2', document_name: 'W-9', book_body_html: null, form_template_id: 'f1' }),
      bookRow({ id: 'b3', document_name: 'Residential contract', audience: 'customer' }),
      bookRow({ id: 'b4', document_name: 'Trade upload terms', flow_kind: 'upload' }),
      bookRow({ id: 'b5', document_name: 'Empty shell', book_body_html: '  ' }),
    ])
    expect(papers.map((p) => [p.paperName, p.hasWords, p.from])).toEqual([
      ['Empty shell', false, 'No words yet. Write it in the Contract library first.'],
      ['Subcontractor Handbook', true, 'From the Contract library'],
      ['W-9', true, 'A form from the Contract library'],
    ])
  })
})

describe('a paper built from settings in Send a paper (punch list #439)', () => {
  const book = [bookRow({}), bookRow({ id: 'b7', document_name: 'Site Secrecy Agreement (sample)', book_body_html: null, settings_def: { settings: [] } }), bookRow({ id: 'b8', document_name: 'Old built paper', settings_def: {} })]

  it('is listed with the words that say it goes from a job, never a job picker’s words', () => {
    const papers = sendablePapers(book)
    expect(papers.filter((p) => p.built).map((p) => [p.paperName, p.from])).toEqual([
      ['Old built paper', BUILT_PAPER_SEND_WORDS.why],
      ['Site Secrecy Agreement (sample)', BUILT_PAPER_SEND_WORDS.why],
    ])
    expect(papers.find((p) => p.paperName === 'Subcontractor Handbook')?.from).toBe('From the Contract library')
  })

  it('is known by its name, with or without a body of its own', () => {
    expect(isBuiltPaperName(book, 'Site Secrecy Agreement (sample)')).toBe(true)
    expect(isBuiltPaperName(book, 'Old built paper')).toBe(true)
    expect(isBuiltPaperName(book, 'Subcontractor Handbook')).toBe(false)
    expect(isBuiltPaperName(book, 'Not in the Book')).toBe(false)
  })

  it('says why another door’s pick opens nothing, by the paper’s name', () => {
    expect(builtPaperSendRefusal(' Site Secrecy Agreement (sample) ')).toBe('Site Secrecy Agreement (sample) is built from settings, so it goes from a job. Keep its words as a paper first, then send that.')
    expect(builtPaperSendRefusal('')).toBe('This paper is built from settings, so it goes from a job. Keep its words as a paper first, then send that.')
  })

  it('passes the plain-words rules', () => {
    for (const line of [BUILT_PAPER_SEND_WORDS.why, BUILT_PAPER_SEND_WORDS.door, builtPaperSendRefusal('Sample paper')]) expect(plainWordsFailures(line), line).toEqual([])
  })
})

describe('the paper step’s own words (finding 522)', () => {
  it('call the window the Contract library, the name on its press, and never the Contract Book', () => {
    for (const words of Object.values(SEND_A_PAPER_WORDS)) expect(words).not.toContain('Contract Book')
    expect(SEND_A_PAPER_WORDS.unread).toBe('The Contract library did not read.')
    expect(SEND_A_PAPER_WORDS.emptyNoun).toBe('papers to send')
    expect(SEND_A_PAPER_WORDS.lead).toBe('Pick a paper from the Contract library. You pick who it is with next.')
  })

  it('pass the plain-words rules', () => {
    expect(plainWordsFailures(SEND_A_PAPER_WORDS.lead)).toEqual([])
    expect(plainWordsFailures(SEND_A_PAPER_WORDS.unread)).toEqual([])
  })
})

describe('signedDayYmd (finding 548)', () => {
  it('is the day the row keeps: a signed day has no time, so it is never moved to another zone', () => {
    expect(signedDayYmd('2026-11-29')).toBe('2026-11-29')
    expect(formatWorkDateYmdMonthDayShort(signedDayYmd('2026-11-29'))).toBe('Nov 29')
    // The fault: the same day read as an instant is midnight UTC, the evening before in the company's zone.
    expect(formatWorkDateYmdMonthDayShort(calendarYmdInAppTzFromIso('2026-11-29'))).toBe('Nov 28')
  })

  it('takes the day off an instant too, and answers nothing for no day', () => {
    expect(signedDayYmd('2026-11-12T18:00:00Z')).toBe('2026-11-12')
    expect(signedDayYmd(null)).toBe('')
    expect(signedDayYmd('')).toBe('')
    expect(signedDayYmd('soon')).toBe('')
  })
})

describe('a row under a find box keeps the keyboard up (finding 509)', () => {
  it('stops the press from taking the cursor out of the box, and leaves the pick to the click', () => {
    let stopped = 0
    KEEPS_THE_KEYBOARD.onMouseDown({ preventDefault: () => stopped++ })
    expect(stopped).toBe(1)
    expect(Object.keys(KEEPS_THE_KEYBOARD)).toEqual(['onMouseDown'])
  })
})

describe('papersMatching', () => {
  const papers = sendablePapers([bookRow({}), bookRow({ id: 'b2', document_name: 'Master Subcontract Agreement' }), bookRow({ id: 'b3', document_name: 'W-9' })])
  it('keeps the papers whose name holds every typed word, without case', () => {
    expect(papersMatching(papers, 'sub hand').map((p) => p.paperName)).toEqual(['Subcontractor Handbook'])
    expect(papersMatching(papers, 'SUB').map((p) => p.paperName)).toEqual(['Master Subcontract Agreement', 'Subcontractor Handbook'])
    expect(papersMatching(papers, 'zebra')).toEqual([])
  })
  it('keeps every paper with nothing typed', () => {
    expect(papersMatching(papers, '   ').length).toBe(3)
  })
})

describe('sendRosterNames', () => {
  it('is each living person once, A to Z, by the name their papers are filed under', () => {
    expect(
      sendRosterNames([
        { account_kind: 'person', is_archived: false, roster_name: 'Priya Nair', account_name: 'Priya N', pay_name: 'Priya Nair' },
        { account_kind: 'person', is_archived: false, roster_name: null, account_name: 'Bryce Tolland', pay_name: 'Bryce Tolland' },
        { account_kind: 'person', is_archived: false, roster_name: ' priya nair ', account_name: null, pay_name: 'priya nair' },
        { account_kind: 'person', is_archived: true, roster_name: 'Gone Away', account_name: null, pay_name: 'Gone Away' },
        { account_kind: 'twin', is_archived: false, roster_name: null, account_name: 'Twin Estimator', pay_name: 'Twin Estimator' },
        { account_kind: 'sample', is_archived: false, roster_name: null, account_name: 'Sample Helper', pay_name: 'Sample Helper' },
        { account_kind: 'person', is_archived: false, roster_name: null, account_name: null, pay_name: '  ' },
      ]),
    ).toEqual(['Bryce Tolland', 'Priya Nair'])
  })
})

describe('sendRoster', () => {
  it('is the same people, each with whether the roster says sub', () => {
    const roster = [
      { account_kind: 'person' as const, is_archived: false, roster_name: 'Priya Nair', account_name: 'Priya N', pay_name: 'Priya Nair', kind: 'helper' },
      { account_kind: 'person' as const, is_archived: false, roster_name: 'Ortega Mechanical', account_name: null, pay_name: 'Ortega Mechanical', kind: 'sub' },
      { account_kind: 'person' as const, is_archived: true, roster_name: 'Gone Away', account_name: null, pay_name: 'Gone Away', kind: 'sub' },
      { account_kind: 'twin' as const, is_archived: false, roster_name: null, account_name: 'Twin Estimator', pay_name: 'Twin Estimator', kind: null },
    ]
    expect(sendRoster(roster)).toEqual([
      { name: 'Ortega Mechanical', sub: true },
      { name: 'Priya Nair', sub: false },
    ])
    expect(sendRoster(roster).map((p) => p.name)).toEqual(sendRosterNames(roster))
  })
})

describe('sendRosterWithCompanies (punch list #403, step 6)', () => {
  const row = (person_id: string | null, roster_name: string, is_archived = false) => ({ person_id, account_kind: 'person' as const, is_archived, roster_name, account_name: null, pay_name: roster_name })
  const people = [
    { name: 'Lee Sample', sub: true },
    { name: 'Priya Nair', sub: false },
  ]
  const companies = [{ id: 'c-mech', name: 'ZZ Sample Mechanical LLC' }]

  it('gives a worker the name of their trade company, and nobody else one', () => {
    const roster = [row('p-lee', 'Lee Sample'), row('p-priya', 'Priya Nair')]
    expect(sendRosterWithCompanies(people, roster, [{ person_id: 'p-lee', company_id: 'c-mech', title: 'Owner' }], companies)).toEqual([
      { name: 'Lee Sample', sub: true, company: 'ZZ Sample Mechanical LLC' },
      { name: 'Priya Nair', sub: false },
    ])
  })

  it('leaves the roster as it was with no links read, and gives a shared name no company', () => {
    expect(sendRosterWithCompanies(people, [row('p-lee', 'Lee Sample')], [], companies)).toEqual(people)
    const twice = [row('p-lee', 'Lee Sample'), row('p-lee-2', 'Lee Sample'), row('p-priya', 'Priya Nair')]
    expect(sendRosterWithCompanies(people, twice, [{ person_id: 'p-lee', company_id: 'c-mech', title: null }], companies)[0]).toEqual({ name: 'Lee Sample', sub: true })
  })
})

describe('quickSendPickPlan', () => {
  const personRow = (over: Partial<QuickSendPersonRow>): QuickSendPersonRow => ({
    id: 'd1',
    person_name: 'Priya Nair',
    document_name: 'Subcontractor Handbook',
    status: 'sent',
    lineage_version: 1,
    sent_at: '2026-11-01T00:00:00Z',
    signer_last_viewed_at: null,
    signed_at: null,
    url: null,
    signing_body_html: '<p>Rules</p>',
    signing_body_format: 'html',
    canonical_document_url: null,
    ...over,
  })
  const book = [bookRow({})]
  it('makes a new copy from the Book for a person who has none', () => {
    const { existing, plan } = quickSendPickPlan({ documentName: 'Subcontractor Handbook', personName: 'Bryce Tolland', templateDocuments: book, personDocuments: [personRow({})] })
    expect(existing).toBeNull()
    expect(plan).toEqual({ kind: 'insert', source: { kind: 'book', appliedTemplateDocumentId: 'b1', signingBodyHtml: '<p>Rules</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } })
  })
  it('reuses the copy a person already has out, so picking them sends it again', () => {
    const { existing, plan } = quickSendPickPlan({ documentName: 'Subcontractor Handbook', personName: 'Priya Nair', templateDocuments: book, personDocuments: [personRow({})] })
    expect(existing?.status).toBe('sent')
    expect(plan).toEqual({ kind: 'reuse', docId: 'd1' })
  })
  it('never reuses a signed copy, and says so when nothing anywhere can be signed', () => {
    const signed = quickSendPickPlan({ documentName: 'Subcontractor Handbook', personName: 'Priya Nair', templateDocuments: book, personDocuments: [personRow({ status: 'signed' })] })
    expect(signed.existing).toBeNull()
    expect(signed.plan.kind).toBe('insert')
    const none = quickSendPickPlan({ documentName: 'Ghost paper', personName: 'Priya Nair', templateDocuments: book, personDocuments: [] })
    expect(none.plan).toEqual({ kind: 'no-content' })
    expect(quickSendNoContentWords('Ghost paper')).toBe('No signable content found for “Ghost paper” — add contract text to its Contract Book entry first.')
  })
})
