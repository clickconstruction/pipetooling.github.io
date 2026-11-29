/**
 * **Fill in and read** (punch list #451): the paper cut into words and values, by the kernel a kept paper is kept by.
 * Every name is made up and every clause is a placeholder.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import type { Clause, ContractPaper } from './assemble'
import { keepPlan } from './keptPaper'
import { FILL_IN_AND_READ_WORDS, paperToRead, readPaperPlain } from './keptPaperRead'
import type { SettingsDef } from './paperSettings'

const choice = (key: string, label: string, fills: Record<string, string> = {}) => ({ key, label, labelEs: '', says: `${label}.`, saysEs: '', out: false, fills, fillsEs: {} })
const def: SettingsDef = {
  settings: [{ key: 'term', label: 'How long', labelEs: '', choices: [choice('short', 'Two years', { years: '2 years' }), choice('long', 'Five years', { years: '5 years' })] }],
  fields: [
    { key: 'party', label: 'The protected party', labelEs: '' },
    { key: 'years', label: 'How long it lasts', labelEs: '' },
    { key: 'contact', label: 'Who to ask', labelEs: '' },
  ],
  levels: [
    { key: 'std', label: 'Standard', labelEs: '', alignedWith: 'Aligned with regular businesses', alignedWithEs: '', picks: { term: 'short' } },
    { key: 'strict', label: 'Strict', labelEs: '', alignedWith: 'Aligned with private research labs', alignedWithEs: '', picks: { term: 'long' } },
  ],
}
const clause = (id: string, order: number, en: string): Clause => ({ id, order, en, es: '', scope: 'all', v: 1, retiredAt: null, retiredBy: null, slot: null, when: null })
const clauses: Clause[] = [
  clause('c1', 1, 'Placeholder words for {party}. Questions go to {contact}.'),
  clause('c2', 2, 'Placeholder words. It lasts {years} after the work ends.'),
  clause('c3', 3, 'Placeholder words with no blank.'),
]
const paper: ContractPaper = { id: 'p1', title: 'Site Secrecy Agreement (sample)', name: 'the sample agreement', between: 'Us and {company}', revision: 3, publishedAt: '2026-11-20T00:00:00.000Z', settingsDef: def }
const STD = { term: 'short' }

describe('the paper as they will read it', () => {
  it('cuts each clause into words, the values the office typed and the values the level filled', () => {
    const read = paperToRead({ paper, clauses, picks: STD, typed: { party: 'Ridgeway Sample Holdings', contact: 'Marisol Vega' } })
    expect(read?.title).toBe('Site Secrecy Agreement (sample)')
    expect(read?.clauses.map((c) => c.n)).toEqual([1, 2, 3])
    expect(read?.clauses[0]?.pieces).toEqual([
      { kind: 'words', text: 'Placeholder words for ' },
      { kind: 'typed', key: 'party', label: 'The protected party', value: 'Ridgeway Sample Holdings' },
      { kind: 'words', text: '. Questions go to ' },
      { kind: 'typed', key: 'contact', label: 'Who to ask', value: 'Marisol Vega' },
      { kind: 'words', text: '.' },
    ])
    // The level's own choice filled this one: it is worked out, and changes with the level.
    expect(read?.clauses[1]?.pieces[1]).toEqual({ kind: 'filled', key: 'years', label: 'How long it lasts', value: '2 years' })
    expect(paperToRead({ paper, clauses, picks: { term: 'long' }, typed: {} })?.clauses[1]?.pieces[1]).toMatchObject({ kind: 'filled', value: '5 years' })
    expect(read?.clauses[2]?.pieces).toEqual([{ kind: 'words', text: 'Placeholder words with no blank.' }])
  })

  it('marks a blank with no value, and says so in the words', () => {
    const read = paperToRead({ paper, clauses, picks: STD, typed: { party: '  ' } })!
    expect(read.clauses[0]?.pieces.filter((p) => p.kind === 'empty')).toEqual([
      { kind: 'empty', key: 'party', label: 'The protected party' },
      { kind: 'empty', key: 'contact', label: 'Who to ask' },
    ])
    expect(readPaperPlain(read)[0]).toBe('1. Placeholder words for Type The protected party. Questions go to Type Who to ask.')
  })

  it('reads exactly the words that are kept', () => {
    const typed = { party: 'Ridgeway Sample Holdings', contact: 'Marisol Vega' }
    const read = paperToRead({ paper, clauses, picks: STD, typed })!
    const kept = keepPlan({ paper, clauses, picks: STD, fields: typed, readRevision: null })
    const keptLines = (kept.entry?.book_body_html ?? '').split('\n').slice(1).map((l) => l.replace(/<[^>]+>/g, '').trim())
    expect(readPaperPlain(read)).toEqual(keptLines)
  })

  it('a clause changed by hand reads as written, with no value to press, and one changed back reads as built', () => {
    const typed = { party: 'Ridgeway Sample Holdings', contact: 'Marisol Vega' }
    const read = paperToRead({ paper, clauses, picks: STD, typed, changed: { c2: ' Placeholder words, changed by hand. ' } })!
    expect(read.clauses[1]).toEqual({ id: 'c2', n: 2, pieces: [{ kind: 'words', text: 'Placeholder words, changed by hand.' }], words: 'Placeholder words, changed by hand.', changed: true })
    // The clause beside it is as built, and says the words a final pass would open on.
    expect(read.clauses[0]?.changed).toBe(false)
    expect(read.clauses[0]?.words).toBe('Placeholder words for Ridgeway Sample Holdings. Questions go to Marisol Vega.')
    // The built words typed again are no change.
    expect(paperToRead({ paper, clauses, picks: STD, typed, changed: { c2: 'Placeholder words. It lasts 2 years after the work ends.' } })!.clauses[1]?.changed).toBe(false)
    // And what is read is still what is kept.
    const kept = keepPlan({ paper, clauses, picks: STD, fields: typed, readRevision: null, changed: { c2: 'Placeholder words, changed by hand.' } })
    expect(readPaperPlain(read)).toEqual((kept.entry?.book_body_html ?? '').split('\n').slice(1).map((l) => l.replace(/<[^>]+>/g, '').trim()))
  })

  it('is nothing for a paper of plain words, and while no level is picked', () => {
    expect(paperToRead({ paper: { ...paper, settingsDef: null }, clauses, picks: STD })).toBeNull()
    expect(paperToRead({ paper, clauses, picks: null })).toBeNull()
  })

  it('its words pass the plain-words rules', () => {
    for (const line of [FILL_IN_AND_READ_WORDS.heading, FILL_IN_AND_READ_WORDS.lead, FILL_IN_AND_READ_WORDS.empty('The protected party'), FILL_IN_AND_READ_WORDS.fromLevel, FILL_IN_AND_READ_WORDS.change, FILL_IN_AND_READ_WORDS.clauseField(2), FILL_IN_AND_READ_WORDS.changedMark, FILL_IN_AND_READ_WORDS.back, FILL_IN_AND_READ_WORDS.changedNote]) expect(plainWordsFailures(line), line).toEqual([])
  })
})
