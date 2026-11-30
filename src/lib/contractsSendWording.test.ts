/** Which words a send carries (the contract editor's change 3). Every name is made up and every word is a placeholder. */
import { describe, expect, it } from 'vitest'
import type { QuickSendBookRow, QuickSendPersonRow } from './contractsQuickSend'
import { quickSendPlan } from './contractsQuickSend'
import { SEND_WORDING_WORDS, copyWordsInNoVersion, quickSendWordingAsk, quickSendWordingAskFor, sendWordingAskWords, todaysWordingPlan, wordingAskForCopy, wordingDiffers, wordingForCompare } from './contractsSendWording'
import { plainWordsFailures } from './plainWords'

const book = (over: Partial<QuickSendBookRow> = {}): QuickSendBookRow => ({ id: 'book-1', document_name: 'Vendor NDA', book_body_html: '<p>Today’s placeholder words.</p>', book_body_format: 'html', canonical_document_url: null, form_template_id: null, book_version_date: null, ...over }) as QuickSendBookRow
const copy = (over: Partial<QuickSendPersonRow> = {}): QuickSendPersonRow => ({ id: 'copy-1', person_name: 'Lee Tran', document_name: 'Vendor NDA', status: 'sent', lineage_version: 1, sent_at: '2026-11-20T15:00:00Z', signer_last_viewed_at: null, signed_at: null, url: null, signing_body_html: '<p>Older placeholder words.</p>', signing_body_format: 'html', canonical_document_url: null, ...over })
const source = { kind: 'book' as const, appliedTemplateDocumentId: 'book-1', signingBodyHtml: '<p>Today’s placeholder words.</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null }

describe('whether a copy’s words differ from the library’s', () => {
  it('compares the words with spaces run together, and none between two tags', () => {
    expect(wordingForCompare('  <p>One  two</p>\n  <p>three</p> ')).toBe('<p>One two</p><p>three</p>')
    expect(wordingForCompare(null)).toBe('')
    expect(wordingDiffers({ signing_body_html: '<p>Today’s   placeholder words.</p>\n', signing_body_format: 'html' }, source)).toBe(false)
  })

  it('differs on other words, on other markup, and on another format', () => {
    expect(wordingDiffers(copy(), source)).toBe(true)
    expect(wordingDiffers({ signing_body_html: '<p><b>Today’s</b> placeholder words.</p>', signing_body_format: 'html' }, source)).toBe(true)
    expect(wordingDiffers({ signing_body_html: source.signingBodyHtml, signing_body_format: 'plain' }, source)).toBe(true)
  })

  it('compares nothing when either side has no words of its own: a link, a form, a paper built from clauses', () => {
    expect(wordingDiffers({ signing_body_html: null, signing_body_format: 'html' }, source)).toBe(false)
    expect(wordingDiffers({ signing_body_html: '   ', signing_body_format: 'html' }, source)).toBe(false)
    expect(wordingDiffers(copy(), { ...source, signingBodyHtml: null })).toBe(false)
  })
})

describe('what the window asks', () => {
  it('asks for an unsigned copy whose words differ, with the library’s words to write onto that same copy', () => {
    expect(quickSendWordingAsk({ existing: copy(), source })).toEqual({ docId: 'copy-1', source })
    expect(quickSendWordingAsk({ existing: copy({ status: 'unsent' }), source })).toEqual({ docId: 'copy-1', source })
  })

  it('asks nothing for the same words, a signed copy, no copy, or a source that is not the library’s own paper', () => {
    expect(quickSendWordingAsk({ existing: copy({ signing_body_html: source.signingBodyHtml }), source })).toBeNull()
    expect(quickSendWordingAsk({ existing: copy({ status: 'signed' }), source })).toBeNull()
    expect(quickSendWordingAsk({ existing: null, source })).toBeNull()
    expect(quickSendWordingAsk({ existing: copy(), source: null })).toBeNull()
    expect(quickSendWordingAsk({ existing: copy(), source: { kind: 'person', signingBodyHtml: '<p>Another copy’s words.</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } })).toBeNull()
  })

  it('today’s wording is the fill plan on the row the send was about to reuse: no second row', () => {
    const ask = quickSendWordingAsk({ existing: copy(), source })!
    expect(todaysWordingPlan(ask)).toEqual({ kind: 'fill', docId: 'copy-1', source })
  })
})

describe('the ask for a send that lands on a copy that is there', () => {
  const docs = [copy(), copy({ id: 'copy-2', person_name: 'Rae Sample', signing_body_html: '<p>Today’s placeholder words.</p>' }), copy({ id: 'other', document_name: 'Site rules' })]

  it('a quick-send pick that reuses a differing copy is asked about, by the plan’s own row', () => {
    const plan = quickSendPlan({ existing: docs[0]!, source })
    expect(plan).toEqual({ kind: 'reuse', docId: 'copy-1' })
    expect(quickSendWordingAskFor({ plan, documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: docs })).toEqual({ docId: 'copy-1', source })
  })

  it('a copy that is out and goes again is asked about by its id, with no plan', () => {
    expect(quickSendWordingAskFor({ docId: 'copy-1', documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: docs })?.docId).toBe('copy-1')
    expect(quickSendWordingAskFor({ docId: 'copy-2', documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: docs })).toBeNull()
  })

  it('a plan that fills or makes a row writes today’s words anyway, and asks nothing', () => {
    for (const plan of [{ kind: 'fill' as const, docId: 'copy-1', source }, { kind: 'insert' as const, source }, { kind: 'no-content' as const }]) {
      expect(quickSendWordingAskFor({ plan, docId: 'copy-1', documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: docs })).toBeNull()
    }
  })

  it('asks nothing with no copy named, a copy of another paper, or a library with no words under that name', () => {
    expect(quickSendWordingAskFor({ documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: docs })).toBeNull()
    expect(quickSendWordingAskFor({ docId: 'gone', documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: docs })).toBeNull()
    expect(quickSendWordingAskFor({ docId: 'other', documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: docs })).toBeNull()
    expect(quickSendWordingAskFor({ docId: 'copy-1', documentName: 'Vendor NDA', templateDocuments: [], personDocuments: docs })).toBeNull()
    // The library's paper is a link or a form now: it has no words to write onto the copy.
    expect(quickSendWordingAskFor({ docId: 'copy-1', documentName: 'Vendor NDA', templateDocuments: [book({ book_body_html: null, canonical_document_url: 'https://example.com/nda.pdf' })], personDocuments: docs })).toBeNull()
    expect(quickSendWordingAskFor({ docId: 'copy-1', documentName: 'Vendor NDA', templateDocuments: [book({ book_body_html: null, form_template_id: 'form-1' })], personDocuments: docs })).toBeNull()
  })

  it('another copy of the person’s is never taken for today’s wording', () => {
    // With no library paper the send's own source falls back to a copy of the person's. That is not today's wording.
    expect(quickSendWordingAskFor({ docId: 'copy-1', documentName: 'Vendor NDA', templateDocuments: [], personDocuments: [...docs, copy({ id: 'copy-3', signing_body_html: '<p>Yet other words.</p>' })] })).toBeNull()
  })
})

describe('one copy read by itself, as a paper’s own Send again reads it', () => {
  it('asks for an unsigned copy whose words differ from the library’s paper of its name', () => {
    expect(wordingAskForCopy({ copy: copy(), templateDocuments: [book()] })).toEqual({ docId: 'copy-1', source })
    expect(wordingAskForCopy({ copy: copy({ status: 'unsent' }), templateDocuments: [book()] })).toEqual({ docId: 'copy-1', source })
  })

  it('asks nothing for the same words, a signed copy, no copy, or a library with no words under that name', () => {
    expect(wordingAskForCopy({ copy: copy({ signing_body_html: source.signingBodyHtml }), templateDocuments: [book()] })).toBeNull()
    expect(wordingAskForCopy({ copy: copy({ status: 'signed' }), templateDocuments: [book()] })).toBeNull()
    expect(wordingAskForCopy({ copy: null, templateDocuments: [book()] })).toBeNull()
    expect(wordingAskForCopy({ copy: copy(), templateDocuments: [] })).toBeNull()
    expect(wordingAskForCopy({ copy: copy(), templateDocuments: [book({ document_name: 'Another paper' })] })).toBeNull()
    expect(wordingAskForCopy({ copy: copy(), templateDocuments: [book({ book_body_html: null, form_template_id: 'form-1' })] })).toBeNull()
  })
})

describe('the words', () => {
  it('today’s wording is the first press, and every sentence is plain', () => {
    expect(SEND_WORDING_WORDS.today).toBe('Send today’s wording')
    expect(SEND_WORDING_WORDS.asWent).toBe('Send it as it went')
    for (const words of [SEND_WORDING_WORDS.line, SEND_WORDING_WORDS.hint]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('a copy whose words are in no version of its paper (finding 600)', () => {
  it('is one that names its library paper and no wording of it', () => {
    expect(copyWordsInNoVersion({ applied_contract_template_document_id: 'book-1', applied_text_version_id: null })).toBe(true)
  })

  it('is not one that names a wording, names no paper, or was read without the two columns', () => {
    expect(copyWordsInNoVersion({ applied_contract_template_document_id: 'book-1', applied_text_version_id: 'version-3' })).toBe(false)
    expect(copyWordsInNoVersion({ applied_contract_template_document_id: null, applied_text_version_id: null })).toBe(false)
    expect(copyWordsInNoVersion({ applied_contract_template_document_id: 'book-1' })).toBe(false)
    expect(copyWordsInNoVersion({})).toBe(false)
  })

  it('the ask says so, from each door', () => {
    const changed = copy({ applied_contract_template_document_id: 'book-1', applied_text_version_id: null })
    expect(quickSendWordingAsk({ existing: changed, source })).toEqual({ docId: 'copy-1', source, wordsInNoVersion: true })
    expect(quickSendWordingAskFor({ plan: { kind: 'reuse', docId: 'copy-1' }, documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: [changed] })?.wordsInNoVersion).toBe(true)
    expect(quickSendWordingAskFor({ docId: 'copy-1', documentName: 'Vendor NDA', templateDocuments: [book()], personDocuments: [changed] })?.wordsInNoVersion).toBe(true)
    expect(wordingAskForCopy({ copy: changed, templateDocuments: [book()] })?.wordsInNoVersion).toBe(true)
  })

  it('a copy that names a version, and one read without the columns, is asked as before', () => {
    expect(quickSendWordingAsk({ existing: copy({ applied_contract_template_document_id: 'book-1', applied_text_version_id: 'version-3' }), source })).toEqual({ docId: 'copy-1', source })
    expect(quickSendWordingAsk({ existing: copy(), source })).toEqual({ docId: 'copy-1', source })
  })

  it('such a copy with the library’s words of today is asked nothing', () => {
    expect(quickSendWordingAsk({ existing: copy({ signing_body_html: '<p>Today’s placeholder words.</p>', applied_contract_template_document_id: 'book-1', applied_text_version_id: null }), source })).toBeNull()
  })

  it('goes as it went first and asks once more before today’s wording; any other copy keeps today’s wording first', () => {
    expect(sendWordingAskWords({ wordsInNoVersion: true })).toEqual({ line: SEND_WORDING_WORDS.noVersionLine, hint: SEND_WORDING_WORDS.noVersionHint, first: 'as-went', asksOnceMore: true })
    expect(sendWordingAskWords({})).toEqual({ line: SEND_WORDING_WORDS.line, hint: SEND_WORDING_WORDS.hint, first: 'today', asksOnceMore: false })
  })

  it('every sentence is plain, and the second ask’s press names its act', () => {
    for (const words of [SEND_WORDING_WORDS.noVersionLine, SEND_WORDING_WORDS.noVersionHint, SEND_WORDING_WORDS.replaceAsk]) expect(plainWordsFailures(words), words).toEqual([])
    expect(SEND_WORDING_WORDS.replace).toBe('Replace its words and send')
    expect(SEND_WORDING_WORDS.keepWords).toBe('Keep its words')
  })
})
