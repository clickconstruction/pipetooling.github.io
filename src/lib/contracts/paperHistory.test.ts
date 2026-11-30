import { describe, expect, it } from 'vitest'
import type { ContractTextVersion } from './contractTextHistory'
import { PAPER_HISTORY_WORDS, copyIsOfPaper, copyWasOut, paperCopyCounts, paperCopyLines, paperDayWords, paperEarlierSigners, paperSigners, paperTodayNotKept, paperVersionLines, paperVersionSigning, versionOfWords, type PaperCopySource, type PaperToday, paperNoWordsNote } from './paperHistory'

// Every name here is made up.
const PAPER: PaperToday = { id: 'p1', document_name: 'Vendor secrecy agreement', book_body_html: '<p>Third words.</p>', book_body_format: 'html' }
const version = (over: Partial<ContractTextVersion>): ContractTextVersion => ({ id: 'v', source_kind: 'contract_book', source_key: 'p1', name: 'Vendor secrecy agreement', body: '', body_format: 'html', version_date: null, change_kind: 'changed', changed_at: '2026-10-01T15:00:00Z', changed_by: null, ...over })
const ROWS = [
  version({ id: 'v3', body: '<p>Third words.</p>', changed_at: '2026-11-03T15:00:00Z', changed_by: 'u2' }),
  version({ id: 'v1', body: '<p>First words.</p>', change_kind: 'baseline', changed_at: '2026-09-01T15:00:00Z' }),
  version({ id: 'v2', body: '<p>Second words.</p>', name: 'Vendor NDA', changed_at: '2026-10-12T15:00:00Z', changed_by: 'u1' }),
]
const nameOf = (id: string | null) => (id === 'u1' ? 'Dana Whitlock' : id === 'u2' ? 'Priya Nair' : null)
const copy = (over: Partial<PaperCopySource>): PaperCopySource => ({ id: 'c', person_name: 'Lena Park', document_name: 'Vendor secrecy agreement', status: 'sent', sent_at: '2026-11-05T16:00:00Z', signed_at: null, signing_body_html: '<p>Third words.</p>', signing_body_format: 'html', applied_contract_template_document_id: 'p1', ...over })

describe('paperDayWords', () => {
  it('reads a plain date and a timestamp, and nothing as nothing', () => {
    expect(paperDayWords('2026-11-03')).toBe('Nov 3, 2026')
    expect(paperDayWords('2026-11-03T18:00:00Z')).toBe('Nov 3, 2026')
    expect(paperDayWords(null)).toBe('')
    expect(paperDayWords('soon')).toBe('')
  })
})

describe('paperVersionLines', () => {
  const lines = paperVersionLines(ROWS, PAPER, nameOf)
  it('numbers from the first kept wording and lists newest first', () => {
    expect(lines.map((l) => l.title)).toEqual(['Version 3', 'Version 2', 'Version 1'])
    expect(lines.map((l) => l.kind)).toEqual(['changed', 'changed', 'first'])
    expect(lines.map((l) => l.savedOn)).toEqual(['Nov 3, 2026', 'Oct 12, 2026', 'Sep 1, 2026'])
    expect(lines.map((l) => l.savedBy)).toEqual(['Priya Nair', 'Dana Whitlock', null])
  })
  it('marks the one version the paper says today', () => {
    expect(lines.map((l) => l.standsToday)).toEqual([true, false, false])
  })
  it('says what each save changed from the one before', () => {
    expect(lines[0]!.changed).toEqual(['The words changed.', 'The name changed from Vendor NDA.'])
    expect(lines[1]!.changed).toEqual(['The words changed.', 'The name changed from Vendor secrecy agreement.'])
    expect(lines[2]!.changed).toEqual(['The paper as it stood when its history began.'])
  })
  it('holds the wording before a save that changed the words, and none for a first version or a save of the name alone', () => {
    expect(lines[0]!.before).toEqual({ title: 'Version 2', body: '<p>Second words.</p>', format: 'html' })
    expect(lines[2]!.before).toBeNull()
    const renamed = paperVersionLines([...ROWS, version({ id: 'v4', body: '<p>Third words.</p>', name: 'New name', changed_at: '2026-11-11T15:00:00Z' })], PAPER)
    expect(renamed[0]!.before).toBeNull()
  })
  it('says a change of format and of version date', () => {
    const more = paperVersionLines([...ROWS, version({ id: 'v4', body: '<p>Third words.</p>', body_format: 'markdown', version_date: '2026-11-10', changed_at: '2026-11-11T15:00:00Z' })], PAPER)
    expect(more[0]!.changed).toEqual(['The format changed from HTML to Markdown.', 'The version date was set to Nov 10, 2026.'])
    // Its format is not the paper's today, so it does not stand, and no older one is marked in its place.
    expect(more.some((l) => l.standsToday)).toBe(false)
  })
  it('gives the row a delete wrote no number, and no version stands once the paper is gone', () => {
    const gone = paperVersionLines([...ROWS, version({ id: 'vx', change_kind: 'removed', changed_at: '2026-11-20T15:00:00Z' })], null)
    expect(gone.map((l) => l.title)).toEqual(['Deleted', 'Version 3', 'Version 2', 'Version 1'])
    expect(gone[0]!.number).toBeNull()
    expect(gone.some((l) => l.standsToday)).toBe(false)
  })
  it('says a first row that is no baseline was the first save', () => {
    expect(paperVersionLines([version({ id: 'a', body: 'Words.' })], null)[0]!.changed).toEqual(['The paper as it was first saved.'])
  })
})

describe('paperTodayNotKept', () => {
  it('is true only when the paper has words that no version holds', () => {
    expect(paperTodayNotKept(paperVersionLines(ROWS, PAPER), PAPER)).toBe(false)
    const edited = { ...PAPER, book_body_html: '<p>Fourth words.</p>' }
    expect(paperTodayNotKept(paperVersionLines(ROWS, edited), edited)).toBe(true)
    expect(paperTodayNotKept([], PAPER)).toBe(true)
    expect(paperTodayNotKept([], { ...PAPER, book_body_html: ' ' })).toBe(false)
    expect(paperTodayNotKept([], null)).toBe(false)
  })
})

describe('copyWasOut and copyIsOfPaper', () => {
  it('counts a sent, a signed and a received copy, and one with a day, and never an unsent one', () => {
    expect(copyWasOut({ status: 'sent', sent_at: null, signed_at: null })).toBe(true)
    expect(copyWasOut({ status: 'received', sent_at: null, signed_at: null })).toBe(true)
    expect(copyWasOut({ status: 'unsent', sent_at: '2026-11-01T00:00:00Z', signed_at: null })).toBe(true)
    expect(copyWasOut({ status: 'unsent', sent_at: null, signed_at: null })).toBe(false)
  })
  it('takes a copy that names the paper, and one that names none and has its name', () => {
    expect(copyIsOfPaper({ applied_contract_template_document_id: 'p1', document_name: 'Another name' }, PAPER)).toBe(true)
    expect(copyIsOfPaper({ applied_contract_template_document_id: null, document_name: ' vendor SECRECY agreement ' }, PAPER)).toBe(true)
    expect(copyIsOfPaper({ applied_contract_template_document_id: 'p2', document_name: 'Vendor secrecy agreement' }, PAPER)).toBe(false)
    expect(copyIsOfPaper({ applied_contract_template_document_id: null, document_name: 'Handbook' }, PAPER)).toBe(false)
  })
})

describe('paperCopyLines', () => {
  const versions = paperVersionLines(ROWS, PAPER, nameOf)
  const out = paperCopyLines({
    paper: PAPER,
    versions,
    copies: [
      copy({ id: 'c1', status: 'signed', signed_at: '2026-11-06' }),
      copy({ id: 'c2', person_name: 'party:00000000-0000-0000-0000-000000000001', party_name: 'Harbor Ridge Supply', signer_name: 'Mina Okafor', signing_body_html: ' <p>Second words.</p>\n', sent_at: '2026-10-14T16:00:00Z' }),
      copy({ id: 'c3', person_name: 'Tomas Reyes', signing_body_html: '<p>Words changed for him.</p>', sent_at: '2026-11-18T16:00:00Z' }),
      copy({ id: 'c4', person_name: 'Never Sent', status: 'unsent', sent_at: null }),
      copy({ id: 'c5', person_name: 'Other Paper', applied_contract_template_document_id: 'p2' }),
      copy({ id: 'c6', person_name: 'gc-company:00000000-0000-0000-0000-000000000002', company_name: 'Bayline Fire Protection', signing_body_html: null, status: 'received', sent_at: '2026-09-02T16:00:00Z' }),
      copy({ id: 'c7', person_name: 'Old Pointer', applied_text_version_id: 'v1', signing_body_html: '<p>Anything.</p>', sent_at: '2026-09-03T16:00:00Z' }),
    ],
    removed: [
      copy({ id: 'r1', person_name: 'Gone Person', signing_body_html: '<p>First words.</p>', sent_at: '2026-09-10T16:00:00Z', removed_at: '2026-09-12T16:00:00Z' }),
      copy({ id: 'r2', person_name: 'Signed Then Deleted', status: 'signed', signed_at: '2026-09-15', sent_at: '2026-09-14T16:00:00Z', removed_at: '2026-09-20T16:00:00Z' }),
      // Put back under its id: the standing copy is the one the page reads.
      copy({ id: 'c1', removed_at: '2026-11-01T16:00:00Z' }),
    ],
  })
  const of = (id: string) => out.copies.find((c) => c.id === id)!

  it('lists the copies that were out, newest first, and leaves out an unsent one and another paper’s', () => {
    expect(out.copies.map((c) => c.id)).toEqual(['c3', 'c1', 'c2', 'r2', 'r1', 'c7', 'c6'])
  })
  it('names who it went to: the party or the company when there is one, with who signs', () => {
    expect([of('c1').who, of('c1').signer]).toEqual(['Lena Park', null])
    expect([of('c2').who, of('c2').signer]).toEqual(['Harbor Ridge Supply', 'Mina Okafor'])
    expect(of('c6').who).toBe('Bayline Fire Protection')
  })
  it('never prints a key as a name', () => {
    const key = paperCopyLines({ paper: PAPER, versions, copies: [copy({ id: 'k', person_name: 'party:00000000-0000-0000-0000-000000000009' })] })
    expect(key.copies[0]!.who).toBe('An outside company')
  })
  it('says the wording each carries: by its pointer, by its words, or that it was changed for the send', () => {
    expect(of('c1').wording).toBe('Version 3')
    expect(of('c2').wording).toBe('Version 2')
    expect(of('c7').wording).toBe('Version 1')
    expect(of('c3').wording).toBe(PAPER_HISTORY_WORDS.changedForSend)
    expect(of('c6').wording).toBe(PAPER_HISTORY_WORDS.noWords)
  })
  it('says each copy’s state and its days', () => {
    expect([of('c1').stateWords, of('c1').sentOn, of('c1').signedOn]).toEqual(['Signed', 'Nov 5, 2026', 'Nov 6, 2026'])
    expect(of('c3').stateWords).toBe('Waiting to be signed')
    expect(of('c6').stateWords).toBe('Received')
    expect([of('r1').stateWords, of('r1').removed, of('r1').removedOn]).toEqual(['Taken back', true, 'Sep 12, 2026'])
    expect(of('r2').stateWords).toBe('Signed, then deleted')
    expect(of('c1').removed).toBe(false)
  })
  it('hands each copy’s own words as it went, and none for a form or a link alone', () => {
    expect([of('c3').body, of('c3').format]).toEqual(['<p>Words changed for him.</p>', 'html'])
    expect(of('c2').body).toBe('<p>Second words.</p>')
    expect(of('c6').body).toBe('')
  })
  it('offers a PDF for a standing copy with words, and for no removed copy or wordless one', () => {
    expect([of('c1').hasPdf, of('c3').hasPdf]).toEqual([true, true])
    expect([of('c6').hasPdf, of('r1').hasPdf, of('r2').hasPdf]).toEqual([false, false, false])
  })
  it('counts the copies of each version, and the page’s totals', () => {
    expect(out.versions.map((v) => [v.title, v.copies])).toEqual([['Version 3', 2], ['Version 2', 1], ['Version 1', 2]])
    expect(paperCopyCounts(out.copies)).toEqual({ sent: 7, signed: 2, waiting: 3, removed: 2 })
  })
})

describe('a paper whose words came back (a walk of 2026-11-29)', () => {
  // Version 1 and version 3 say the same words. Version 2 said others between them.
  const rows = [
    version({ id: 'a1', body: 'Words A.', body_format: 'plain', change_kind: 'baseline', changed_at: '2026-09-01T15:00:00Z' }),
    version({ id: 'a2', body: 'Words B.', body_format: 'plain', changed_at: '2026-10-01T15:00:00Z' }),
    version({ id: 'a3', body: 'Words A.', body_format: 'plain', changed_at: '2026-11-03T15:00:00Z' }),
  ]
  const paper = { ...PAPER, book_body_html: 'Words A.', book_body_format: 'plain' }
  const versions = paperVersionLines(rows, paper)
  const title = (at: string | null) => versionOfWords(versions, 'Words A.', 'plain', at)?.title
  it('a copy carries the version that stood when it went, not the newest that reads alike', () => {
    expect(title('2026-09-10T16:00:00Z')).toBe('Version 1')
    expect(title('2026-11-05T16:00:00Z')).toBe('Version 3')
    // A plain day counts to its end.
    expect(title('2026-11-03')).toBe('Version 3')
    expect(title('2026-09-01')).toBe('Version 1')
  })
  it('a plain day ends at the company’s own midnight, not at seven in the evening', () => {
    // Saved at 8:30 PM Central on Nov 3, which is already Nov 4 by the clock in Greenwich.
    const late = paperVersionLines([...rows.slice(0, 2), version({ id: 'a3', body: 'Words A.', body_format: 'plain', changed_at: '2026-11-04T02:30:00Z' })], paper)
    expect(versionOfWords(late, 'Words A.', 'plain', '2026-11-03')?.title).toBe('Version 3')
    expect(versionOfWords(late, 'Words A.', 'plain', '2026-11-02')?.title).toBe('Version 1')
  })
  it('a copy older than every one of them carries the oldest, and a copy with no day the newest', () => {
    expect(title('2026-08-01T16:00:00Z')).toBe('Version 1')
    expect(title(null)).toBe('Version 3')
  })
  it('counts each copy under the version it carries', () => {
    const out = paperCopyLines({
      paper,
      versions,
      copies: [
        copy({ id: 'old', person_name: 'Early Hire', signing_body_html: 'Words A.', signing_body_format: 'plain', sent_at: '2026-09-10T16:00:00Z' }),
        copy({ id: 'new', person_name: 'Late Hire', signing_body_html: 'Words A.', signing_body_format: 'plain', sent_at: '2026-11-05T16:00:00Z' }),
      ],
    })
    expect(out.copies.map((c) => [c.who, c.wording])).toEqual([['Late Hire', 'Version 3'], ['Early Hire', 'Version 1']])
    expect(out.versions.map((v) => [v.title, v.copies])).toEqual([['Version 3', 1], ['Version 2', 0], ['Version 1', 1]])
  })
})

describe('the name a copy’s presses carry', () => {
  const versions = paperVersionLines(ROWS, PAPER)
  const names = (copies: PaperCopySource[]) => paperCopyLines({ paper: PAPER, versions, copies }).copies.map((c) => c.pressWho)
  it('is who it went to, when no other copy went to them', () => {
    expect(names([copy({ id: 'c1', person_name: 'Lena Park' }), copy({ id: 'c2', person_name: 'Tomas Reyes' })])).toEqual(['Lena Park', 'Tomas Reyes'])
  })
  it('takes its day when two went to the same one, and its place when they went on one day', () => {
    const supply = (id: string, sent: string) => copy({ id, person_name: 'party:00000000-0000-0000-0000-000000000001', party_name: 'Harbor Ridge Supply', sent_at: sent })
    expect(names([supply('c1', '2026-11-05T16:00:00Z'), supply('c2', '2026-10-14T16:00:00Z')])).toEqual(['Harbor Ridge Supply, sent Nov 5, 2026', 'Harbor Ridge Supply, sent Oct 14, 2026'])
    const same = names([supply('c1', '2026-11-05T16:00:00Z'), supply('c2', '2026-11-05T18:00:00Z'), copy({ id: 'c3', person_name: 'Lena Park' })])
    expect(new Set(same).size).toBe(3)
    expect(same.filter((n) => n.startsWith('Harbor Ridge Supply, sent Nov 5, 2026, copy ')).sort()).toEqual(['Harbor Ridge Supply, sent Nov 5, 2026, copy 1', 'Harbor Ridge Supply, sent Nov 5, 2026, copy 2'])
  })
  it('names a copy that was taken back apart too, from the one that stands and from each other (finding 599)', () => {
    const learner = (id: string, removedAt: string | null) => copy({ id, person_name: 'ZZ Test Learner', sent_at: '2026-11-29T18:00:00Z', ...(removedAt ? { removed_at: removedAt } : {}) })
    const out = paperCopyLines({ paper: PAPER, versions, copies: [learner('c1', null)], removed: [learner('r1', '2026-11-29T19:00:00Z'), learner('r2', '2026-11-29T20:00:00Z'), learner('r3', '2026-11-29T21:00:00Z')] }).copies.map((c) => c.pressWho)
    expect(out).toHaveLength(4)
    expect(new Set(out).size).toBe(4)
    expect(out.every((n) => /^ZZ Test Learner, sent Nov 29, 2026, copy [1-4]$/.test(n))).toBe(true)
  })
})

describe('copies that carry no words of their own (finding 611)', () => {
  const versions = paperVersionLines(ROWS, PAPER)
  const lines = (copies: PaperCopySource[]) => paperCopyLines({ paper: PAPER, versions, copies }).copies

  it('are said under the versions, since no version counts them', () => {
    const form = copy({ id: 'f1', person_name: 'Lena Park', status: 'signed', signed_at: '2026-11-06', signing_body_html: null })
    expect(paperNoWordsNote(lines([form]))).toBe('1 copy sent carries no words of its own. No version counts it.')
    expect(paperNoWordsNote(lines([form, copy({ id: 'f2', person_name: 'Tomas Reyes', signing_body_html: '   ' })]))).toBe('2 copies sent carry no words of their own. No version counts them.')
  })

  it('nothing is said when every copy carries words, or no copy is listed', () => {
    expect(paperNoWordsNote(lines([copy({ id: 'c1' })]))).toBeNull()
    expect(paperNoWordsNote([])).toBeNull()
  })
})

describe('who signed each version (punch list #459, step 1)', () => {
  const versions = paperVersionLines(ROWS, PAPER, nameOf)
  const page = (copies: PaperCopySource[], removed: PaperCopySource[] = []) => paperCopyLines({ paper: PAPER, versions, copies, removed })
  const third = copy({ id: 's3', person_name: 'Lena Park', status: 'signed', signed_at: '2026-11-06', sent_at: '2026-11-05T16:00:00Z' })
  const second = (over: Partial<PaperCopySource>) => copy({ signing_body_html: '<p>Second words.</p>', status: 'signed', sent_at: '2026-10-14T16:00:00Z', signed_at: '2026-10-15', ...over })
  const first = (over: Partial<PaperCopySource>) => copy({ signing_body_html: '<p>First words.</p>', status: 'signed', sent_at: '2026-09-02T16:00:00Z', signed_at: '2026-09-03', ...over })

  it('counts a version’s signed, waiting and removed copies, and names the signers newest first', () => {
    const out = page(
      [third, copy({ id: 'w3', person_name: 'Tomas Reyes', sent_at: '2026-11-10T16:00:00Z' }), copy({ id: 'r3', person_name: 'Mina Okafor', status: 'received', sent_at: '2026-11-12T16:00:00Z', signed_at: '2026-11-13' }), second({ id: 's2', person_name: 'Old Hand' })],
      [copy({ id: 'gone', person_name: 'Gone Person', status: 'signed', signed_at: '2026-11-07', removed_at: '2026-11-09T16:00:00Z' })],
    )
    const v3 = paperVersionSigning(out.copies, 'v3')
    expect({ signed: v3.signed, waiting: v3.waiting, removed: v3.removed }).toEqual({ signed: 2, waiting: 1, removed: 1 })
    expect(v3.signers.map((c) => [c.who, c.signedOn, c.state])).toEqual([['Mina Okafor', 'Nov 13, 2026', 'received'], ['Lena Park', 'Nov 6, 2026', 'signed']])
    const v2 = paperVersionSigning(out.copies, 'v2')
    expect([v2.signed, v2.waiting, v2.removed, v2.signers.map((c) => c.who)]).toEqual([1, 0, 0, ['Old Hand']])
    expect(paperVersionSigning(out.copies, 'v1')).toEqual({ signed: 0, waiting: 0, removed: 0, signers: [] })
  })

  it('never counts a copy changed for its send under a version', () => {
    const out = page([copy({ id: 'x', person_name: 'Tomas Reyes', status: 'signed', signed_at: '2026-11-19', signing_body_html: '<p>Words changed for him.</p>' })])
    expect(versions.map((v) => paperVersionSigning(out.copies, v.id).signed)).toEqual([0, 0, 0])
    expect(paperEarlierSigners(out.versions, out.copies)).toBeNull()
  })

  it('says who signed an earlier version, and how many signed the one that stands', () => {
    const out = page([third, second({ id: 's2', person_name: 'party:00000000-0000-0000-0000-000000000001', party_name: 'Harbor Ridge Supply', signer_name: 'Mina Okafor' }), first({ id: 's1', person_name: 'Old Hand' })])
    expect(paperEarlierSigners(out.versions, out.copies)).toEqual({
      stands: 'Version 3',
      current: 1,
      earlier: [
        { copyId: 's2', who: 'Harbor Ridge Supply', signer: 'Mina Okafor', version: 'Version 2', signedOn: 'Oct 15, 2026', received: false },
        { copyId: 's1', who: 'Old Hand', signer: null, version: 'Version 1', signedOn: 'Sep 3, 2026', received: false },
      ],
    })
  })

  it('leaves out a signer who signed again, and lists one who signed two earlier versions once, by the newer', () => {
    const out = page([third, first({ id: 'again', person_name: 'Lena Park' }), second({ id: 'b2', person_name: 'Old Hand' }), first({ id: 'b1', person_name: 'Old Hand' })])
    const said = paperEarlierSigners(out.versions, out.copies)
    expect(said?.current).toBe(1)
    expect(said?.earlier.map((e) => [e.who, e.version])).toEqual([['Old Hand', 'Version 2']])
  })

  it('says nothing when nobody is behind, when only a waiting or a removed copy is, and when no version stands', () => {
    expect(paperEarlierSigners(page([third]).versions, page([third]).copies)).toBeNull()
    const waits = page([third, second({ id: 'w', person_name: 'Old Hand', status: 'sent', signed_at: null })])
    expect(paperEarlierSigners(waits.versions, waits.copies)).toBeNull()
    const gone = page([third], [first({ id: 'g', person_name: 'Old Hand', removed_at: '2026-09-20T16:00:00Z' })])
    expect(paperEarlierSigners(gone.versions, gone.copies)).toBeNull()
    const none = paperVersionLines(ROWS, { ...PAPER, book_body_html: '<p>Words in no version.</p>' }, nameOf)
    const out = paperCopyLines({ paper: PAPER, versions: none, copies: [second({ id: 's2', person_name: 'Old Hand' })] })
    expect(paperEarlierSigners(out.versions, out.copies)).toBeNull()
  })

  it('a received paper is a signature for the count, and says it was received', () => {
    const out = page([third, second({ id: 'rec', person_name: 'gc-company:00000000-0000-0000-0000-000000000002', company_name: 'Bayline Fire Protection', status: 'received' })])
    expect(paperEarlierSigners(out.versions, out.copies)?.earlier).toEqual([{ copyId: 'rec', who: 'Bayline Fire Protection', signer: null, version: 'Version 2', signedOn: 'Oct 15, 2026', received: true }])
  })
})

describe('everyone who signed the paper, before a save (punch list #459, step 4)', () => {
  const versions = paperVersionLines(ROWS, PAPER, nameOf)
  it('lists each signer once, by their newest signature, and never one who waits or whose copy is gone', () => {
    const out = paperCopyLines({
      paper: PAPER,
      versions,
      copies: [
        copy({ id: 'a3', person_name: 'Lena Park', status: 'signed', signed_at: '2026-11-06' }),
        copy({ id: 'a1', person_name: 'Lena Park', status: 'signed', signed_at: '2026-09-03', sent_at: '2026-09-02T16:00:00Z', signing_body_html: '<p>First words.</p>' }),
        copy({ id: 'b', person_name: 'Tomas Reyes', status: 'signed', signed_at: '2026-11-19', sent_at: '2026-11-18T16:00:00Z', signing_body_html: '<p>Words changed for him.</p>' }),
        copy({ id: 'w', person_name: 'Still Waiting', sent_at: '2026-11-20T16:00:00Z' }),
      ],
      removed: [copy({ id: 'g', person_name: 'Gone Person', status: 'signed', signed_at: '2026-10-01', removed_at: '2026-10-05T16:00:00Z' })],
    })
    expect(paperSigners(out.versions, out.copies).map((e) => [e.who, e.version, e.signedOn])).toEqual([
      ['Tomas Reyes', PAPER_HISTORY_WORDS.changedForSend, 'Nov 19, 2026'],
      ['Lena Park', 'Version 3', 'Nov 6, 2026'],
    ])
  })
})
