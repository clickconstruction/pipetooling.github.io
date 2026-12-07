/**
 * The window that shows a signing code (punch list #458, step 6): the site a job's code names, the paper it opens on,
 * the list under the code and its words. Every name, company and address here is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { plainWordsFailures } from '../plainWords'
import { paperSiteColumns } from '../addresses/paperSite'
import type { BookPaperRow } from '../jobs/jobPapers'
import { SIGNING_CODE_WORDS, signingCodeNoWords } from '../../../supabase/functions/_shared/signingCode'
import { quickSendNoContentWords } from '../contractsQuickSend'
import {
  JOB_CODE_NO_ADDRESS,
  SHOW_SIGNING_CODE_LABEL,
  SIGNING_CODE_WINDOW_WORDS,
  codeCounts,
  codeCountsWords,
  codeEndsWords,
  codeHasEnded,
  codeInPersonUrl,
  codeIsFullWords,
  codeLineSignedAsWords,
  codeLineWords,
  codeLines,
  codePaperChoices,
  codePapersHeldHint,
  codePaperStart,
  codeSiteColumns,
  codeSiteLabel,
  codeTakeBackConfirm,
  codeUnwitnessed,
  jobCodeSite,
  shownCodeOf,
  WITNESS_LINE_LABEL,
  lineAwaitsWitness,
  witnessLabel,
  witnessLineName,
  witnessListPress,
  witnessNoteIsStale,
  witnessPress,
  witnessedWords,
  type CodePaperRow,
} from './signingCodeWindow'

const book = (over: Partial<BookPaperRow> & { id: string; document_name: string }): BookPaperRow => ({ book_body_html: '<p>The words.</p>', book_body_format: 'html', canonical_document_url: null, form_template_id: null, book_version_date: '2026-11-01', updated_at: '2026-11-01T00:00:00Z', tags: [], flow_kind: null, ...over }) as BookPaperRow
const BOOK: BookPaperRow[] = [
  book({ id: 'b-secrecy-old', document_name: 'Site secrecy agreement', book_version_date: '2026-10-01', tags: ['secrecy'] }),
  book({ id: 'b-secrecy', document_name: 'Site secrecy agreement', book_version_date: '2026-11-20', tags: ['secrecy'] }),
  book({ id: 'b-nda', document_name: 'Vendor NDA' }),
  book({ id: 'b-form', document_name: 'W-9', form_template_id: 'form-1', book_body_html: null }),
  book({ id: 'b-empty', document_name: 'Empty paper', book_body_html: '  ' }),
  book({ id: 'b-blank', document_name: 'Blank paper', book_body_html: '<p>For {code_name}.</p>', tags: ['secrecy'] }),
  book({ id: 'b-flow', document_name: 'Flow paper', flow_kind: 'sub' }),
  book({ id: 'b-settings', document_name: 'Sub NDA', book_body_html: null, settings_def: { topics: [] } }),
  book({ id: 'b-link', document_name: 'Linked paper', book_body_html: null, canonical_document_url: 'https://example.com/paper.pdf' }),
]

const row = (over: Partial<CodePaperRow> & { id: string }): CodePaperRow => ({ status: 'sent', created_at: '2026-11-30T20:14:00Z', signer_name: 'Lena Park', signer_printed_name: null, signing_for: null, party_name: 'Lena Park', signer_last_viewed_at: null, signer_consented_at: null, signed_at: null, witnessed_at: null, ...over })

describe('the site a job’s code names', () => {
  it('is the job’s address, in the columns a sent paper uses, with the print off', () => {
    const got = jobCodeSite({ job_address: ' 118 Old Quarry Trl, Sampleton, TX ' })
    expect(got.dead).toBeNull()
    expect(got.site).toMatchObject({ kind: 'address', address: '118 Old Quarry Trl, Sampleton, TX' })
    expect(codeSiteColumns(got.site)).toEqual(paperSiteColumns(got.site, false))
    expect(codeSiteColumns(got.site).site_prints_address).toBe(false)
    expect(codeSiteLabel(got.site)).toBe('118 Old Quarry Trl, Sampleton, TX')
  })

  it('is none for a job with no address, and the press says why', () => {
    for (const job_address of [null, undefined, '', '   ']) expect(jobCodeSite({ job_address })).toEqual({ site: null, dead: JOB_CODE_NO_ADDRESS })
    expect(plainWordsFailures(JOB_CODE_NO_ADDRESS)).toEqual([])
  })

  it('says a development by its name, and no site as No site', () => {
    expect(codeSiteLabel({ kind: 'development', developmentId: 'd1', name: 'Old Quarry Ranch' })).toBe('Old Quarry Ranch')
    expect(codeSiteLabel(null)).toBe('No site')
    expect(codeSiteColumns(null)).toEqual({ site_development_id: null, site_address_key: null, site_address: null, site_prints_address: false })
  })
})

describe('the papers a code can carry', () => {
  const { usable, held } = codePaperChoices(BOOK)

  it('are any of the library’s papers a send can send, a form and a link among them, each at its newest copy, by name', () => {
    expect(usable).toEqual([
      { id: 'b-blank', name: 'Blank paper', secrecy: true },
      { id: 'b-link', name: 'Linked paper', secrecy: false },
      { id: 'b-secrecy', name: 'Site secrecy agreement', secrecy: true },
      { id: 'b-nda', name: 'Vendor NDA', secrecy: false },
      { id: 'b-form', name: 'W-9', secrecy: false },
    ])
  })

  it('leaves off an empty paper and one built from a job’s settings, each with the reason, and offers a paper with a blank', () => {
    // The reason is the window's own (finding 1014): what the paper lacks, never the send's sentence for a send that failed.
    expect(held).toEqual([
      { name: 'Empty paper', why: 'It has nothing to sign yet. Add its words in the Contract library.' },
      { name: 'Sub NDA', why: 'It is built from a job’s settings, so it is signed from the job.' },
    ])
    expect(JSON.stringify(held)).not.toContain('No signable content')
    expect(JSON.stringify(held)).not.toContain('Contract Book')
    for (const h of held) expect(plainWordsFailures(h.why)).toEqual([])
    // The function's two sentences are still the ones the window knows: a change to either shows here.
    expect(signingCodeNoWords('Empty paper')).toBe(quickSendNoContentWords('Empty paper'))
    expect(SIGNING_CODE_WORDS.settings).toContain('built from a job’s settings')
  })

  it('says the papers a code cannot carry in one hint for a paper pick', () => {
    expect(codePapersHeldHint(held)).toBe('Not offered: Empty paper. It has nothing to sign yet. Add its words in the Contract library. Not offered: Sub NDA. It is built from a job’s settings, so it is signed from the job.')
    expect(codePapersHeldHint([])).toBe('')
  })

  it('never offers a paper the flow editor added', () => {
    expect([...usable.map((c) => c.name), ...held.map((h) => h.name)]).not.toContain('Flow paper')
  })

  it('is nothing for an empty library', () => {
    expect(codePaperChoices([])).toEqual({ usable: [], held: [] })
  })
})

describe('the paper a code opens on', () => {
  // One usable secrecy paper: the book without the second one.
  const { usable } = codePaperChoices(BOOK.filter((b) => b.id !== 'b-blank'))

  it('is the paper the site already asks, matched by name to its newest copy', () => {
    expect(codePaperStart({ book: BOOK, usable, siteAsksId: 'b-secrecy-old', lastShownId: 'b-nda' })).toEqual({ choice: { id: 'b-secrecy', name: 'Site secrecy agreement', secrecy: true }, why: 'site' })
  })

  it('else the one this person showed last', () => {
    expect(codePaperStart({ book: BOOK, usable, siteAsksId: null, lastShownId: 'b-nda' })).toEqual({ choice: { id: 'b-nda', name: 'Vendor NDA', secrecy: false }, why: 'last' })
  })

  it('else the only usable paper ticked Secrecy agreement', () => {
    expect(codePaperStart({ book: BOOK, usable })).toEqual({ choice: { id: 'b-secrecy', name: 'Site secrecy agreement', secrecy: true }, why: 'only' })
  })

  it('passes over a paper a code cannot carry, and one that left the library', () => {
    expect(codePaperStart({ book: BOOK, usable, siteAsksId: 'b-empty', lastShownId: 'gone' })?.why).toBe('only')
    expect(codePaperStart({ book: BOOK, usable, siteAsksId: 'b-settings' })?.why).toBe('only')
  })

  it('asks once when two secrecy papers are usable, or none is', () => {
    const two = codePaperChoices([...BOOK, book({ id: 'b-mutual', document_name: 'Mutual secrecy agreement', tags: ['secrecy'] })]).usable
    expect(codePaperStart({ book: BOOK, usable: two })).toBeNull()
    expect(codePaperStart({ book: BOOK, usable: usable.filter((c) => !c.secrecy) })).toBeNull()
    expect(codePaperStart({ book: [], usable: [] })).toBeNull()
  })
})

describe('the code the window holds', () => {
  it('is read from the function’s answer', () => {
    expect(shownCodeOf({ ok: true, code_id: 'c1', url: 'https://app.example.com/contract/code?c=abc', ends_at: '2026-11-30T21:14:00.000Z', document_name: 'Vendor NDA' })).toEqual({ codeId: 'c1', url: 'https://app.example.com/contract/code?c=abc', endsAt: '2026-11-30T21:14:00.000Z', paperName: 'Vendor NDA' })
  })

  it('is none when the answer is not one', () => {
    expect(shownCodeOf({ ok: true, code_id: 'c1' })).toBeNull()
    expect(shownCodeOf({ ok: false, code_id: 'c1', url: 'u', ends_at: 'e' })).toBeNull()
    expect(shownCodeOf(null)).toBeNull()
  })

  it('opens on our own phone with the in-person mark', () => {
    expect(codeInPersonUrl('https://app.example.com/contract/code?c=abc')).toBe('https://app.example.com/contract/code?c=abc&inperson=1')
    expect(codeInPersonUrl('https://app.example.com/contract/code')).toBe('https://app.example.com/contract/code?inperson=1')
    // A code drawn with the short address opens on this app's own origin, never by way of prts.co (v2.9162).
    expect(codeInPersonUrl('HTTPS://PRTS.CO/G/S/0123456789ABCDE')).toBe('/g/s/0123456789abcde?inperson=1')
    expect(codeInPersonUrl('http://localhost:5173/g/s/0123456789abcde')).toBe('/g/s/0123456789abcde?inperson=1')
  })

  it('has ended once someone ended it or its hour is up, by the row when it reads and the clock when it does not', () => {
    const endsAt = '2026-11-30T21:14:00.000Z'
    const now = Date.parse('2026-11-30T20:30:00.000Z')
    expect(codeHasEnded({ ends_at: endsAt, ended_at: null }, endsAt, now)).toBe(false)
    expect(codeHasEnded({ ends_at: endsAt, ended_at: '2026-11-30T20:20:00.000Z' }, endsAt, now)).toBe(true)
    expect(codeHasEnded(null, endsAt, now)).toBe(false)
    expect(codeHasEnded(null, endsAt, Date.parse(endsAt))).toBe(true)
  })

  it('says when it ends, in the company’s zone, and that the signer reads no site', () => {
    expect(plainSentence(codeEndsWords('2026-11-30T21:14:00.000Z'))).toBe('The signer reads nothing about the site. The code ends when you close this window, or at 3:14 PM.')
    expect(plainSentence(codeEndsWords('soon'))).toBe('The signer reads nothing about the site. The code ends when you close this window, or in an hour.')
  })
})

describe('the list under the code', () => {
  const rows: CodePaperRow[] = [
    row({ id: 'started', created_at: '2026-11-30T20:20:00Z', signer_name: 'Sam Ortiz', party_name: 'Sam Ortiz' }),
    row({ id: 'reading', signer_name: 'Omar Reyes', signing_for: 'Reyes Drywall', party_name: 'Reyes Drywall', signer_last_viewed_at: '2026-11-30T20:19:00Z' }),
    row({ id: 'signed', status: 'signed', signer_name: 'Lena Park', signer_printed_name: 'Lena M. Park', signing_for: 'Tallgrass Supply Co.', party_name: 'Tallgrass Supply Co.', signer_last_viewed_at: '2026-11-30T20:15:00Z', signer_consented_at: '2026-11-30T20:16:00Z', signed_at: '2026-11-30' }),
    row({ id: 'seen', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Northgate Electric', signing_for: 'Northgate Electric', signer_consented_at: '2026-11-30T20:17:00Z', witnessed_at: '2026-11-30T20:18:00Z' }),
    row({ id: 'replaced', status: 'superseded' }),
  ]
  const lines = codeLines(rows)

  it('is one line a paper that is out or signed, newest first', () => {
    expect(lines.map((l) => l.id)).toEqual(['started', 'reading', 'seen', 'signed'])
  })

  it('says where each stands, who, and their company', () => {
    expect(lines.map((l) => [l.state, l.name, l.company, l.witnessed])).toEqual([
      ['started', 'Sam Ortiz', null, false],
      ['reading', 'Omar Reyes', 'Reyes Drywall', false],
      ['signed', 'Dana Whitfield', 'Northgate Electric', true],
      ['signed', 'Lena Park', 'Tallgrass Supply Co.', false],
    ])
  })

  it('keeps the name typed on the code’s page, and adds the signature’s name when it differs (finding 743)', () => {
    // Lena typed in as Lena Park and signed as Lena M. Park: the line is still hers by the name the Leader was told.
    const lena = lines.find((l) => l.id === 'signed')!
    expect([lena.name, lena.signedAs]).toEqual(['Lena Park', 'Lena M. Park'])
    expect(plainSentence(codeLineSignedAsWords(lena))).toBe('signed as Lena M. Park')
    expect(codeLineSignedAsWords(lena)).not.toBe(plainSentence(codeLineSignedAsWords(lena)))
    // The same name, in another case or spacing, adds nothing; nor does a line that is not signed.
    const same = codeLines([row({ id: 'a', status: 'signed', signer_name: 'Lena Park', signer_printed_name: ' lena  park ' }), row({ id: 'b', signer_name: 'Sam Ortiz', signer_printed_name: 'S. Ortiz' })])
    expect(same.map((l) => [l.name, l.signedAs, codeLineSignedAsWords(l)])).toEqual([
      ['Lena Park', null, ''],
      ['Sam Ortiz', null, ''],
    ])
    // A row that keeps no typed name shows the name signed with, and adds nothing.
    const bare = codeLines([row({ id: 'c', status: 'signed', signer_name: null, party_name: null, signer_printed_name: 'Dana Whitfield' })])
    expect([bare[0]!.name, bare[0]!.signedAs]).toEqual(['Dana Whitfield', null])
    // A company is never the signer's own name, by either name.
    const own = codeLines([row({ id: 'd', status: 'signed', signer_name: 'Lena Park', signer_printed_name: 'Lena M. Park', party_name: 'Lena M. Park' })])
    expect(own[0]!.company).toBeNull()
  })

  it('words each line with its time in the company’s zone', () => {
    expect(lines.map((l) => [codeLineWords(l).chip, plainSentence(codeLineWords(l).detail)])).toEqual([
      ['Started', 'Typed in at 2:20 PM. The paper is not opened yet.'],
      ['Reading', 'Opened the paper at 2:19 PM.'],
      ['Signed, seen', 'Signed at 2:17 PM.'],
      ['Signed', 'Signed at 2:16 PM.'],
    ])
  })

  it('still words a line whose row keeps no moment', () => {
    const bare = codeLines([row({ id: 'x', created_at: null }), row({ id: 'y', status: 'signed', created_at: null, signer_name: null, party_name: null })])
    expect(bare.map((l) => [l.name, plainSentence(codeLineWords(l).detail)])).toEqual([
      ['Lena Park', 'The paper is not opened yet.'],
      ['Someone', 'It is signed.'],
    ])
  })

  it('counts them, with each count marked', () => {
    expect(codeCounts(lines)).toEqual({ signed: 2, reading: 1, started: 1 })
    expect(plainSentence(codeCountsWords(lines))).toBe('2 signed, 1 reading, 1 not opened yet.')
    expect(codeCountsWords(lines)).not.toBe(plainSentence(codeCountsWords(lines)))
    expect(codeCountsWords([])).toBe('')
  })

  it('offers one press for the signed lines nobody has seen signed, and names its count', () => {
    expect(codeUnwitnessed(lines)).toBe(1)
    expect(witnessLabel(1)).toBe('I saw this person sign')
    expect(witnessLabel(3)).toBe('I saw these 3 sign')
    expect(witnessedWords(1)).toBe('Kept. You saw 1 person sign.')
    expect(witnessedWords(2)).toBe('Kept. You saw 2 people sign.')
  })

  it('names the one person the press marks, so it is told from a line already seen (finding 720)', () => {
    // Four lines, one signed and seen, one signed and not: the press says which one it is for.
    expect(witnessPress(lines)).toEqual({ label: 'I saw Lena Park sign', hint: '' })
    // A row that keeps no name has none to say.
    expect(witnessPress(codeLines([row({ id: 'y', status: 'signed', signer_name: null, party_name: null })]))).toEqual({ label: 'I saw this person sign', hint: '' })
  })

  it('keeps its count for several, and says which lines it marks when the list holds others', () => {
    const two = [row({ id: 'a', status: 'signed', signer_name: 'Lena Park' }), row({ id: 'b', status: 'signed', signer_name: 'Omar Reyes' })]
    expect(witnessPress(codeLines(two))).toEqual({ label: 'I saw these 2 sign', hint: '' })
    const seenToo = [...two, row({ id: 'c', status: 'signed', signer_name: 'Dana Whitfield', witnessed_at: '2026-11-30T20:18:00Z' })]
    expect(witnessPress(codeLines(seenToo))).toEqual({ label: 'I saw these 2 sign', hint: 'It marks the 2 lines that read Signed.' })
    const readingToo = [...two, row({ id: 'd', signer_name: 'Sam Ortiz', signer_last_viewed_at: '2026-11-30T20:19:00Z' })]
    expect(witnessPress(codeLines(readingToo))?.hint).toBe('It marks the 2 lines that read Signed.')
  })

  it('gives each signed line nobody has marked a press of its own, named for the person (finding 734)', () => {
    expect(lines.map((l) => lineAwaitsWitness(l))).toEqual([false, false, false, true])
    expect(WITNESS_LINE_LABEL).toBe('I saw them sign')
    // By the name typed on the code's page, which is the line's own name (finding 743).
    expect(witnessLineName(lines[3]!)).toBe('I saw Lena Park sign')
    expect(witnessLineName({ name: 'Someone' })).toBe('I saw them sign')
  })

  it('keeps the one press for the whole list once two or more lines wait, and drops it for one', () => {
    // One line waits: its own press is the same act.
    expect(witnessListPress(lines)).toBeNull()
    const two = codeLines([row({ id: 'a', status: 'signed', signer_name: 'Lena Park' }), row({ id: 'b', status: 'signed', signer_name: 'Omar Reyes' })])
    expect(witnessListPress(two)).toEqual({ label: 'I saw these 2 sign', hint: '' })
    expect(witnessListPress([])).toBeNull()
  })

  it('offers no press when nothing waits for it', () => {
    expect(witnessPress([])).toBeNull()
    expect(witnessPress(codeLines([row({ id: 'a' }), row({ id: 'c', status: 'signed', witnessed_at: '2026-11-30T20:18:00Z' })]))).toBeNull()
  })

  it('says when the code has made every paper it may', () => {
    expect(codeIsFullWords(24)).toBe('')
    expect(codeIsFullWords(null)).toBe('')
    expect(codeIsFullWords(25)).toBe('This code has made 25 papers, the most one code makes. Show a new code for anyone else.')
  })

  it('confirms a take-back in words that say what goes', () => {
    expect(codeTakeBackConfirm({ name: 'Omar Reyes' }, 'Vendor NDA')).toEqual({
      title: 'Take it back: Vendor NDA',
      message: 'This deletes the copy of Vendor NDA that Omar Reyes started. Their signing link stops working. Nobody is emailed. It cannot be undone.',
      confirmLabel: 'Take back the paper',
      danger: true,
    })
  })
})

describe('the words', () => {
  it('name the press', () => {
    expect(SHOW_SIGNING_CODE_LABEL).toBe('Show a signing code')
  })

  it('says of an empty list that nobody has typed in, which a page open on a phone does not make false (finding 728)', () => {
    expect(SIGNING_CODE_WINDOW_WORDS.empty).toBe('Nobody has typed in yet. Turn the screen to them.')
    expect(SIGNING_CODE_WINDOW_WORDS.empty).not.toMatch(/scan/i)
  })

  it('are plain', () => {
    const W = SIGNING_CODE_WINDOW_WORDS
    for (const line of [W.whichPaperLead, W.noPaper, W.pressLead, W.empty, W.takeBackWho, W.endedLead, W.notLive, W.seen, codeIsFullWords(25), plainSentence(codeEndsWords('2026-11-30T21:14:00.000Z'))]) expect(plainWordsFailures(line), line).toEqual([])
  })
})

describe('Tell me (step 7)', () => {
  it('a code’s answer carries its pick, and an older function’s answer carries none', async () => {
    const { shownCodeOf: read } = await import('./signingCodeWindow')
    const answer = { ok: true, code_id: 'c1', url: 'https://app.example.com/contract/code?c=abc', ends_at: '2026-11-30T21:14:00.000Z', document_name: 'Vendor NDA' }
    expect(read({ ...answer, tell: { push: false, email: true } })?.tell).toEqual({ push: false, email: true })
    expect(read(answer)).not.toHaveProperty('tell')
    expect(read({ ...answer, tell: { push: 'yes' } })).not.toHaveProperty('tell')
  })

  it('prints each of the four picks, with Here in every one', async () => {
    const { CODE_TELL_WORDS, CODE_TELL_START, codeTellKey, codeTellOfKey } = await import('./signingCodeWindow')
    expect(CODE_TELL_WORDS).toEqual({ push: 'Here and by push', push_email: 'Here, by push and by email', email: 'Here and by email', here: 'Here only' })
    expect(CODE_TELL_WORDS[codeTellKey(CODE_TELL_START)]).toBe('Here and by push')
    for (const key of Object.keys(CODE_TELL_WORDS)) expect(codeTellKey(codeTellOfKey(key)!)).toBe(key)
    for (const words of Object.values(CODE_TELL_WORDS)) expect(words.startsWith('Here')).toBe(true)
  })

  it('lists the four picks and then a text, grey, with why', async () => {
    const { codeTellChoices, codeTellTextWords, codeTellOfKey, CODE_TELL_TEXT_KEY } = await import('./signingCodeWindow')
    const off = codeTellChoices(false)
    expect(off.map((c) => c.value)).toEqual(['push', 'push_email', 'email', 'here', 'text'])
    expect(off.filter((c) => c.disabled).map((c) => c.label)).toEqual(['By text. The company’s texts are off.'])
    expect(codeTellChoices(null)[4]!.label).toBe(codeTellTextWords(false))
    expect(codeTellChoices(true)[4]).toEqual({ value: 'text', label: 'By text. Not built yet.', disabled: true })
    // The grey value is never a pick the function would keep.
    expect(codeTellOfKey(CODE_TELL_TEXT_KEY)).toBeNull()
  })

  it('the words are plain', async () => {
    const { plainWordsFailures } = await import('../plainWords')
    const { CODE_TELL_WORDS, codeTellTextWords } = await import('./signingCodeWindow')
    for (const words of [SIGNING_CODE_WINDOW_WORDS.tellHint, SIGNING_CODE_WINDOW_WORDS.tellFailed, codeTellTextWords(false), codeTellTextWords(true), ...Object.values(CODE_TELL_WORDS)]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('the note of a witness press, once someone else signs (finding 744)', () => {
  const line = (id: string, state: 'started' | 'reading' | 'signed', witnessed = false) => ({ id, state, witnessed })

  it('stands while no new line awaits a witness', () => {
    // The list press marked both: nobody waits.
    expect(witnessNoteIsStale(new Set(), [line('p1', 'signed', true), line('p2', 'signed', true)])).toBe(false)
    // A line's own press marked one of two: the other waited before and still does.
    expect(witnessNoteIsStale(new Set(['p1']), [line('p1', 'signed'), line('p2', 'signed', true)])).toBe(false)
    // Someone typing in or reading changes nothing.
    expect(witnessNoteIsStale(new Set(), [line('p1', 'signed', true), line('p3', 'reading'), line('p4', 'started')])).toBe(false)
  })

  it('goes once a line awaits a witness that did not before', () => {
    expect(witnessNoteIsStale(new Set(), [line('p1', 'signed', true), line('p3', 'signed')])).toBe(true)
    // One marked and one new in the same read: the count is the same, and the note is still stale.
    expect(witnessNoteIsStale(new Set(['p1']), [line('p1', 'signed', true), line('p3', 'signed')])).toBe(true)
  })
})
