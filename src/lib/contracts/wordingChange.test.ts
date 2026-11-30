import { describe, expect, it } from 'vitest'
import { WORDING_CHANGE_WORDS, wordingChange, wordingChangeCounts, wordingChangeShown, wordingChangeSummary, wordingChangeWords } from './wordingChange'
import { plainWordsFailures } from '../plainWords'

// Every word here is made up.
const plain = (body: string) => ({ body, format: 'plain' })
const kinds = (lines: Array<{ kind: string; text?: string; count?: number }>) => lines.map((l) => (l.kind === 'gap' ? `gap ${l.count}` : `${l.kind}:${l.text}`))

describe('wordingChange', () => {
  it('marks a paragraph whose words mostly stayed as one paragraph that changed, with the words that went and came (finding 634)', () => {
    const lines = wordingChange(plain('One.\n\nThe vendor keeps the job secret for three years.\n\nThree.'), plain('One.\n\nThe vendor keeps the job secret for two years.\n\nThree.'))
    expect(kinds(lines)).toEqual(['same:One.', 'changed:The vendor keeps the job secret for two years.', 'same:Three.'])
    const changed = lines[1]!
    expect(changed.kind === 'changed' && changed.parts).toEqual([
      { kind: 'same', text: 'The vendor keeps the job secret for' },
      { kind: 'removed', text: 'three' },
      { kind: 'added', text: 'two' },
      { kind: 'same', text: 'years.' },
    ])
    expect(wordingChangeCounts(lines)).toEqual({ changed: 1, added: 0, removed: 0 })
  })
  it('a paragraph replaced by one with other words stays taken out and added', () => {
    const lines = wordingChange(plain('One.\n\nPayment is due in thirty days.\n\nThree.'), plain('One.\n\nTexas law governs this paper.\n\nThree.'))
    expect(kinds(lines)).toEqual(['same:One.', 'removed:Payment is due in thirty days.', 'added:Texas law governs this paper.', 'same:Three.'])
    expect(wordingChangeCounts(lines)).toEqual({ changed: 0, added: 1, removed: 1 })
  })
  it('pairs each paragraph taken out with the one most like it, in order, and leaves the rest as they were', () => {
    const before = 'The vendor keeps the job secret for three years.\n\nPayment is due in thirty days of the bill.'
    const after = 'A new clause nobody had before.\n\nThe vendor keeps the job secret for two years.\n\nPayment is due in sixty days of the bill.\n\nAnother new clause at the end.'
    expect(kinds(wordingChange(plain(before), plain(after)))).toEqual([
      'added:A new clause nobody had before.',
      'changed:The vendor keeps the job secret for two years.',
      'changed:Payment is due in sixty days of the bill.',
      'added:Another new clause at the end.',
    ])
  })
  it('marks a paragraph added at the end and one taken out of the middle', () => {
    expect(kinds(wordingChange(plain('One.\n\nTwo.'), plain('One.\n\nTwo.\n\nThree.')))).toEqual(['same:One.', 'same:Two.', 'added:Three.'])
    expect(kinds(wordingChange(plain('One.\n\nTwo.\n\nThree.'), plain('One.\n\nThree.')))).toEqual(['same:One.', 'removed:Two.', 'same:Three.'])
  })
  it('reads HTML and plain words alike, so a change of layout alone is no change', () => {
    const lines = wordingChange({ body: '<h2>Scope</h2><p>The sub does the work.</p>', format: 'html' }, plain('Scope\n\nThe sub does the work.'))
    expect(wordingChangeCounts(lines)).toEqual({ changed: 0, added: 0, removed: 0 })
    expect(kinds(lines)).toEqual(['same:Scope', 'same:The sub does the work.'])
  })
  it('reads an empty wording as nothing, so every paragraph of the other is the change', () => {
    expect(kinds(wordingChange(plain(''), plain('One.\n\nTwo.')))).toEqual(['added:One.', 'added:Two.'])
    expect(kinds(wordingChange(plain('One.'), { body: null, format: null }))).toEqual(['removed:One.'])
  })
})

describe('wordingChangeShown', () => {
  const body = (n: number, swap?: number) => Array.from({ length: n }, (_, i) => (i === swap ? 'Changed clause.' : `Clause ${i + 1}.`)).join('\n\n')
  it('keeps each change with a paragraph on each side and folds the long runs between', () => {
    const shown = wordingChangeShown(wordingChange(plain(body(10)), plain(body(10, 5))))
    expect(kinds(shown)).toEqual(['gap 4', 'same:Clause 5.', 'removed:Clause 6.', 'added:Changed clause.', 'same:Clause 7.', 'gap 3'])
  })
  it('folds everything when nothing changed', () => {
    expect(kinds(wordingChangeShown(wordingChange(plain(body(3)), plain(body(3)))))).toEqual(['gap 3'])
  })
  it('folds nothing when the changes sit close together', () => {
    const shown = wordingChangeShown(wordingChange(plain('A.\n\nB.\n\nC.'), plain('A.\n\nB two.\n\nC.')))
    expect(kinds(shown)).toEqual(['same:A.', 'removed:B.', 'added:B two.', 'same:C.'])
  })
})

describe('two paragraphs compared a word at a time', () => {
  it('says what share of the longer one’s words both hold, and puts the words taken out before the ones added', () => {
    const words = wordingChangeWords('The term is three years from signing.', 'The term is two years and one month from signing.')!
    expect(words.parts).toEqual([
      { kind: 'same', text: 'The term is' },
      { kind: 'removed', text: 'three' },
      { kind: 'added', text: 'two' },
      { kind: 'same', text: 'years' },
      { kind: 'added', text: 'and one month' },
      { kind: 'same', text: 'from signing.' },
    ])
    expect(words.alike).toBeCloseTo(6 / 10)
  })
  it('compares nothing when either has no word', () => {
    expect(wordingChangeWords('', 'Words.')).toBeNull()
    expect(wordingChangeWords('Words.', '   ')).toBeNull()
  })
  it('does not compare two paragraphs too long to compare, which then stay taken out and added', () => {
    const long = (word: string) => Array.from({ length: 1300 }, (_, i) => `${word}${i}`).join(' ')
    expect(wordingChangeWords(long('a'), long('a'))).toBeNull()
    expect(kinds(wordingChange(plain(`${long('a')} end`), plain(`${long('a')} close`))).map((k) => k.split(':')[0])).toEqual(['removed', 'added'])
  })
})

describe('the panel’s heading', () => {
  it('says each count apart from its words, the first naming the paragraphs, and leaves out a count of none', () => {
    expect(wordingChangeSummary({ changed: 1, added: 0, removed: 0 })).toEqual([{ n: 1, words: 'paragraph changed' }])
    expect(wordingChangeSummary({ changed: 2, added: 1, removed: 3 })).toEqual([
      { n: 2, words: 'paragraphs changed' },
      { n: 1, words: 'added' },
      { n: 3, words: 'taken out' },
    ])
    expect(wordingChangeSummary({ changed: 0, added: 1, removed: 1 })).toEqual([
      { n: 1, words: 'paragraph added' },
      { n: 1, words: 'taken out' },
    ])
    expect(wordingChangeSummary({ changed: 0, added: 0, removed: 2 })).toEqual([{ n: 2, words: 'paragraphs taken out' }])
    expect(wordingChangeSummary({ changed: 0, added: 0, removed: 0 })).toEqual([])
  })
  it('its legend is plain words', () => {
    expect(plainWordsFailures(WORDING_CHANGE_WORDS.changedLegend)).toEqual([])
  })
})
