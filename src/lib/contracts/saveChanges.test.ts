import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { SAVE_CHANGES_WORDS, saveChangeSaid, signersBeforeSaveWords } from './saveChanges'

const plain = (body: string) => ({ body, format: 'plain' })

describe('what this save changes, before Save (punch list #459, step 4)', () => {
  it('says nothing while the typed words are the saved words', () => {
    expect(saveChangeSaid(plain('One.\n\nTwo.'), plain('One.\n\nTwo.'))).toEqual({ kind: 'none' })
    expect(saveChangeSaid(plain('One.\n\nTwo.'), plain('  One.\n\nTwo.\n'))).toEqual({ kind: 'none' })
  })

  it('counts paragraphs changed, added and taken out, as See what changed counts them', () => {
    expect(saveChangeSaid(plain('The first line of words stays here.\n\nTwo.'), plain('The first line of words stays there.\n\nTwo.\n\nThree.'))).toEqual({
      kind: 'words',
      summary: [{ n: 1, words: 'paragraph changed' }, { n: 1, words: 'added' }],
    })
    expect(saveChangeSaid(plain('One.\n\nTwo.'), plain('One.'))).toEqual({ kind: 'words', summary: [{ n: 1, words: 'paragraph taken out' }] })
  })

  it('says the layout alone changed when the words read the same in another format', () => {
    expect(saveChangeSaid({ body: '<p>One.</p><p>Two.</p>', format: 'html' }, plain('One.\n\nTwo.'))).toEqual({ kind: 'layout' })
    expect(saveChangeSaid({ body: '<p>One.</p>', format: 'html' }, { body: '<p><strong>One.</strong></p>', format: 'html' })).toEqual({ kind: 'layout' })
  })

  it('counts the signers in words', () => {
    expect(signersBeforeSaveWords(1)).toEqual({ n: 1, words: 'person signed the words before this save.' })
    expect(signersBeforeSaveWords(6)).toEqual({ n: 6, words: 'people signed the words before this save.' })
  })

  it('the words a first-timer reads are plain', () => {
    for (const words of [SAVE_CHANGES_WORDS.layoutOnly, SAVE_CHANGES_WORDS.nobodySigned, SAVE_CHANGES_WORDS.keep, SAVE_CHANGES_WORDS.reading]) expect(plainWordsFailures(words), words).toEqual([])
  })
})
