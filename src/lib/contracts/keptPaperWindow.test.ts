/**
 * The builder's window over a site's panel (punch list #451): its words and small rules. Made-up names only.
 */
import { describe, expect, it } from 'vitest'
import { DEMO_BUILT_ID, DEMO_DEF, demoBuiltRow, demoKeptRow } from '../../test/fixtures/keptPaperDemo'
import { plainWordsFailures } from '../plainWords'
import { flowDefFromBook } from './jobPaperFlow'
import { KEPT_WORDS } from './keptPaper'
import { KEPT_WINDOW_SETTINGS_HREF, KEPT_WINDOW_WORDS, builtPapers, keptToast, siteFlowDef } from './keptPaperWindow'

describe('the papers the window can walk', () => {
  it('are the library’s papers built from settings, by name, and never a kept paper or one written by hand', () => {
    const book = [demoKeptRow('k1', 'Kept at Strict', 'Strict', 3), { ...demoBuiltRow(), id: 'b2', document_name: 'A second built paper' }, demoBuiltRow(), { id: 'h1', document_name: 'Written by hand', settings_def: null }]
    expect(builtPapers(book)).toEqual([
      { id: 'b2', name: 'A second built paper' },
      { id: DEMO_BUILT_ID, name: 'ZZ Test built paper' },
    ])
    expect(builtPapers([{ id: 'h1', document_name: 'Written by hand' }])).toEqual([])
  })
})

describe('the walk, for a site', () => {
  const def = siteFlowDef(flowDefFromBook(DEMO_DEF, { paperId: DEMO_BUILT_ID, title: 'ZZ Test built paper', job: 'this site' }))
  it('says this site where a job’s walk says this job, and its last press keeps the words', () => {
    expect(def.words.basisAsk).toBe('Pick the level this site’s paper should express.')
    expect(def.words.reviewTitle).toBe('This site’s paper')
    expect(def.words.confirmPress).toBe(KEPT_WORDS.keep)
    expect(def.words.confirmPress).toBe('Keep these words as a paper')
    expect(def.words.beforeConfirm).toBe('Nobody is asked to sign until secrecy is turned on.')
    for (const words of Object.values(def.words)) expect(words).not.toMatch(/this job|require/i)
  })
  it('keeps the builder’s own topics and levels', () => {
    expect(def.topics.map((t) => t.key)).toEqual(['photos', 'term'])
    expect(def.levels.map((l) => l.name)).toEqual(['Standard', 'Strict'])
  })
})

describe('the words', () => {
  it('pass the plain-words rules', () => {
    const def = siteFlowDef(flowDefFromBook(DEMO_DEF, { paperId: DEMO_BUILT_ID, title: 'ZZ Test built paper', job: 'this site' }))
    const said = [...Object.values(KEPT_WINDOW_WORDS), keptToast('ZZ Test site paper'), def.words.offSays, def.words.offReview, def.words.offNote, def.words.basisAsk, def.words.beforeConfirm]
    for (const words of said) expect(plainWordsFailures(words), words).toEqual([])
  })

  it('the words for a library with no built paper pass the plain-words rules', () => {
    for (const w of [KEPT_WINDOW_WORDS.none, KEPT_WINDOW_WORDS.noneTakes, KEPT_WINDOW_WORDS.noneWording, KEPT_WINDOW_WORDS.byHand]) expect(plainWordsFailures(w)).toEqual([])
    expect(KEPT_WINDOW_WORDS.openSettings).toBe('Open Contracts and clauses')
    expect(KEPT_WINDOW_SETTINGS_HREF).toBe('/settings?tab=settings-clauses')
  })

})
