import { describe, expect, it } from 'vitest'
import { wordingChange, wordingChangeCounts, wordingChangeShown } from './wordingChange'

// Every word here is made up.
const plain = (body: string) => ({ body, format: 'plain' })
const kinds = (lines: Array<{ kind: string; text?: string; count?: number }>) => lines.map((l) => (l.kind === 'gap' ? `gap ${l.count}` : `${l.kind}:${l.text}`))

describe('wordingChange', () => {
  it('marks a paragraph that changed as the old one taken out and the new one added', () => {
    const lines = wordingChange(plain('One.\n\nThe vendor keeps it secret.\n\nThree.'), plain('One.\n\nThe vendor keeps it secret for two years.\n\nThree.'))
    expect(kinds(lines)).toEqual(['same:One.', 'removed:The vendor keeps it secret.', 'added:The vendor keeps it secret for two years.', 'same:Three.'])
    expect(wordingChangeCounts(lines)).toEqual({ added: 1, removed: 1 })
  })
  it('marks a paragraph added at the end and one taken out of the middle', () => {
    expect(kinds(wordingChange(plain('One.\n\nTwo.'), plain('One.\n\nTwo.\n\nThree.')))).toEqual(['same:One.', 'same:Two.', 'added:Three.'])
    expect(kinds(wordingChange(plain('One.\n\nTwo.\n\nThree.'), plain('One.\n\nThree.')))).toEqual(['same:One.', 'removed:Two.', 'same:Three.'])
  })
  it('reads HTML and plain words alike, so a change of layout alone is no change', () => {
    const lines = wordingChange({ body: '<h2>Scope</h2><p>The sub does the work.</p>', format: 'html' }, plain('Scope\n\nThe sub does the work.'))
    expect(wordingChangeCounts(lines)).toEqual({ added: 0, removed: 0 })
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
