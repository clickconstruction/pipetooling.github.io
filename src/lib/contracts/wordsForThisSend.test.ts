// @vitest-environment jsdom
// The HTML cases need a document: with none, the sanitizer keeps the words and drops every tag.
import { describe, expect, it } from 'vitest'
import { changeableSendSource, planWithWordsForThisSend, sourceWithWordsForThisSend, wordsForThisSendChanged, wordsForThisSendRefusal, wordsKeptForThisSend } from './wordsForThisSend'

// Every name here is made up.
describe('wordsForThisSendChanged', () => {
  it('is false for the library’s own words, spaces around them aside', () => {
    expect(wordsForThisSendChanged('Vendor keeps it secret.', '  Vendor keeps it secret.\n')).toBe(false)
    expect(wordsForThisSendChanged(null, '  ')).toBe(false)
  })
  it('is true for any other words', () => {
    expect(wordsForThisSendChanged('Vendor keeps it secret.', 'Vendor keeps it secret for two years.')).toBe(true)
  })
})

describe('wordsForThisSendRefusal', () => {
  it('holds no words, and words a signer could not read', () => {
    expect(wordsForThisSendRefusal('  \n', 'plain')).toBe('Type the words this copy goes with. A paper with no words cannot be sent.')
    expect(wordsForThisSendRefusal('<script>1</script>', 'html')).toBe('These words have nothing a signer could read. Type the words this copy goes with.')
  })
  it('lets words go', () => {
    expect(wordsForThisSendRefusal('Words.', 'plain')).toBeNull()
    expect(wordsForThisSendRefusal('<p>Words.</p>', 'html')).toBeNull()
  })
})

describe('wordsKeptForThisSend', () => {
  it('keeps nothing when the words are the library’s', () => {
    expect(wordsKeptForThisSend('Words.', ' Words. ', 'plain')).toBeNull()
  })
  it('keeps changed words as they are stored', () => {
    expect(wordsKeptForThisSend('Words.', '  Words for Harbor Ridge alone.  ', 'plain')).toBe('Words for Harbor Ridge alone.')
    expect(wordsKeptForThisSend('<p>Words.</p>', '<p>Words for them.</p><script>x()</script>', 'html')).toBe('<p>Words for them.</p>')
  })
  it('keeps nothing when the stored words come out as the library’s own', () => {
    expect(wordsKeptForThisSend('<p>Words.</p>', '<p>Words.</p><script>x()</script>', 'html')).toBeNull()
  })
})

describe('sourceWithWordsForThisSend', () => {
  const source = { kind: 'book' as const, appliedTemplateDocumentId: 'p1', signingBodyHtml: 'Words.', signingBodyFormat: 'plain', canonicalDocumentUrl: null }
  it('puts the kept words in the library’s place and leaves the paper it came from named', () => {
    expect(sourceWithWordsForThisSend(source, 'Words for them alone.')).toEqual({ ...source, signingBodyHtml: 'Words for them alone.' })
  })
  it('hands the source back untouched with nothing kept', () => {
    expect(sourceWithWordsForThisSend(source, null)).toBe(source)
  })
})

describe('changeableSendSource', () => {
  const book = { kind: 'book' as const, appliedTemplateDocumentId: 'p1', signingBodyHtml: 'Words.', signingBodyFormat: 'plain', canonicalDocumentUrl: null }
  it('is a library paper with words of its own', () => {
    expect(changeableSendSource(book, false)).toBe(book)
  })
  it('is never a form, a link alone, a paper only a copy holds, or nothing', () => {
    expect(changeableSendSource(book, true)).toBeNull()
    expect(changeableSendSource({ ...book, signingBodyHtml: ' ', canonicalDocumentUrl: 'https://example.test/p.pdf' }, false)).toBeNull()
    expect(changeableSendSource({ kind: 'person', signingBodyHtml: 'Words.', signingBodyFormat: 'plain', canonicalDocumentUrl: null }, false)).toBeNull()
    expect(changeableSendSource(null, false)).toBeNull()
  })
})

describe('planWithWordsForThisSend', () => {
  const book = { kind: 'book' as const, appliedTemplateDocumentId: 'p1', signingBodyHtml: 'Words.', signingBodyFormat: 'plain', canonicalDocumentUrl: null }
  const changed = { ...book, signingBodyHtml: 'Words for them alone.' }
  it('hands the plan back with nothing kept', () => {
    const plan = { kind: 'insert' as const, source: book }
    expect(planWithWordsForThisSend(plan, book, null)).toBe(plan)
  })
  it('a send that writes its own row writes it with the kept words', () => {
    expect(planWithWordsForThisSend({ kind: 'insert', source: book }, book, 'Words for them alone.')).toEqual({ kind: 'insert', source: changed })
    expect(planWithWordsForThisSend({ kind: 'fill', docId: 'd1', source: book }, book, 'Words for them alone.')).toEqual({ kind: 'fill', docId: 'd1', source: changed })
  })
  it('a send that would reuse the unsigned copy fills that same copy, and makes no second row', () => {
    expect(planWithWordsForThisSend({ kind: 'reuse', docId: 'd9' }, book, 'Words for them alone.')).toEqual({ kind: 'fill', docId: 'd9', source: changed })
  })
  it('a plan with nothing to send stays as it is', () => {
    expect(planWithWordsForThisSend({ kind: 'no-content' }, book, 'Words.')).toEqual({ kind: 'no-content' })
  })
})
