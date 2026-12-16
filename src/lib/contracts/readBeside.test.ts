import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { READ_BESIDE_WORDS, WORDS_VIEWS, pdfDiffersFromPage } from './readBeside'

describe('what the signer reads, beside the words (punch list #459, step 3)', () => {
  it('offers the box, both, and the signer’s view, in that order', () => {
    expect(WORDS_VIEWS.map((v) => [v.view, v.label])).toEqual([['write', 'Write'], ['both', 'Both'], ['read', 'Read']])
  })

  it('says the PDF prints plain only for words that carry markup', () => {
    expect(pdfDiffersFromPage('plain', true)).toBe(false)
    expect(pdfDiffersFromPage('html', true)).toBe(true)
    expect(pdfDiffersFromPage('markdown', true)).toBe(true)
    expect(pdfDiffersFromPage('html', false)).toBe(false)
  })

  it('the words a first-timer reads are plain', () => {
    for (const words of [READ_BESIDE_WORDS.heading, READ_BESIDE_WORDS.empty, READ_BESIDE_WORDS.pdfPrintsPlain]) expect(plainWordsFailures(words), words).toEqual([])
  })
})
