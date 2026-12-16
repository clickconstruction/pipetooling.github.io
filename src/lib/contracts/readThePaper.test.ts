import { describe, expect, it } from 'vitest'
import type { QuickSendPlan } from '../contractsQuickSend'
import { READ_THE_PAPER, readThePaperSource, readThePaperViews, ruledBlanksNote } from './readThePaper'

const book = (words: string | null, format = 'markdown') => ({ kind: 'book' as const, appliedTemplateDocumentId: 'paper-1', signingBodyHtml: words, signingBodyFormat: format, canonicalDocumentUrl: null })

describe('where the send window finds the paper’s words', () => {
  it('a pick that writes a new row carries its plan’s words, a change for this send among them', () => {
    const plan: QuickSendPlan = { kind: 'insert', source: book('Changed for ZZ Test Supply.') }
    expect(readThePaperSource({ plan })).toEqual({ kind: 'held', words: { body: 'Changed for ZZ Test Supply.', format: 'markdown' } })
  })

  it('a pick that fills a copy carries the words it will write, not the copy’s', () => {
    const plan: QuickSendPlan = { kind: 'fill', docId: 'copy-1', source: book('<p>Today.</p>', 'html') }
    expect(readThePaperSource({ plan, docId: 'copy-1' })).toEqual({ kind: 'held', words: { body: '<p>Today.</p>', format: 'html' } })
  })

  it('a pick that reuses the person’s copy reads that copy', () => {
    expect(readThePaperSource({ plan: { kind: 'reuse', docId: 'copy-1' } })).toEqual({ kind: 'copy', docId: 'copy-1' })
  })

  it('a paper sent again reads its own copy', () => {
    expect(readThePaperSource({ docId: 'copy-2' })).toEqual({ kind: 'copy', docId: 'copy-2' })
  })

  it('a company’s first send reads the words the caller holds', () => {
    expect(readThePaperSource({ held: { body: 'The library’s words.', format: 'plain' } })).toEqual({ kind: 'held', words: { body: 'The library’s words.', format: 'plain' } })
  })

  it('once a press has written the row, the row is read, whatever the plan said', () => {
    const plan: QuickSendPlan = { kind: 'insert', source: book('The plan’s words.') }
    expect(readThePaperSource({ written: 'copy-9', plan, held: { body: 'Held.', format: 'plain' } })).toEqual({ kind: 'copy', docId: 'copy-9' })
  })

  it('a paper that is a link alone, a pick with nothing to send and a send with no row have nothing to read', () => {
    expect(readThePaperSource({ plan: { kind: 'insert', source: book(null) } })).toBeNull()
    expect(readThePaperSource({ plan: { kind: 'insert', source: book('   ') } })).toBeNull()
    expect(readThePaperSource({ plan: { kind: 'no-content' }, docId: 'copy-1' })).toBeNull()
    expect(readThePaperSource({ held: { body: '', format: 'html' } })).toBeNull()
    expect(readThePaperSource({})).toBeNull()
  })

  it('words with no format named read as HTML, as a copy does', () => {
    expect(readThePaperSource({ held: { body: '<p>Words.</p>', format: '' } })).toEqual({ kind: 'held', words: { body: '<p>Words.</p>', format: 'html' } })
  })
})

describe('what Read the paper offers', () => {
  const copy = { kind: 'copy' as const, docId: 'copy-1' }

  it('one wording with no label when the window asks nothing', () => {
    expect(readThePaperViews({ source: copy })).toEqual([{ key: 'goes', label: null, source: copy }])
  })

  it('both wordings when the window asks which goes, the copy as it went first', () => {
    const views = readThePaperViews({ source: copy, today: { body: 'Today’s words.', format: 'plain' } })
    expect(views.map((v) => [v.key, v.label])).toEqual([
      ['as-went', READ_THE_PAPER.asWent],
      ['today', READ_THE_PAPER.today],
    ])
    expect(views[1]!.source).toEqual({ kind: 'held', words: { body: 'Today’s words.', format: 'plain' } })
  })

  it('nothing when there is nothing to read', () => {
    expect(readThePaperViews({ source: null, today: { body: 'Today’s words.', format: 'plain' } })).toEqual([])
  })
})

describe('the note under a paper that holds blanks nobody fills (v2.9281)', () => {
  it('says nothing for a paper with none', () => {
    expect(ruledBlanksNote([])).toBeNull()
  })
  it('names the one blank', () => {
    expect(ruledBlanksNote(['address'])).toBe('The signer reads a line to write on where the paper says address. Nothing fills it.')
  })
  it('counts and names several', () => {
    expect(ruledBlanksNote(['Company legal name', 'Vendor legal name', 'code name', 'address'])).toBe('The signer reads a line to write on for each of these 4 blanks: Company legal name, Vendor legal name, code name and address. Nothing fills them.')
  })
})
