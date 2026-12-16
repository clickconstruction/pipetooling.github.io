/**
 * A built paper's words kept as a paper of plain words (punch list #451). Every name is made up, and every clause is a
 * placeholder: no line here is wording anyone signs.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import type { Clause, ContractPaper } from './assemble'
import { KEPT_WORDS, keepPlan, keptBodyHtml, keptChangedWords, keptFromTags, keptLine, keptMadeFrom, keptPaperName, keptPaperOf, keptPapersAtLevel, keptReadState, keptRowWords, keptTags, keptTagsOf, tagsWithoutKept, withChangedClauses, withKeptTags, type KeptBookRow, KEPT_EDITED_WORDS, keptEditedWords, tagsAfterLibraryEdit } from './keptPaper'
import { isSecrecyPaper } from './secrecyTag'
import { settingsDefProblems, type SettingsDef } from './paperSettings'

const SOURCE = '3f0c2a44-1111-4222-8333-444455556666'
const choice = (key: string, label: string, says: string) => ({ key, label, labelEs: '', says, saysEs: '', out: false, fills: {}, fillsEs: {} })
const def: SettingsDef = {
  settings: [{ key: 'photos', label: 'Photos', labelEs: '', choices: [choice('ask', 'Ask first', 'Ask before any photo.'), choice('none', 'None', 'No photos at all.')] }],
  fields: [{ key: 'party', label: 'Party', labelEs: '' }],
  levels: [
    { key: 'std', label: 'Standard', labelEs: '', alignedWith: 'Aligned with regular businesses', alignedWithEs: '', picks: { photos: 'ask' } },
    { key: 'strict', label: 'Strict', labelEs: '', alignedWith: 'Aligned with private research labs', alignedWithEs: '', picks: { photos: 'none' } },
  ],
}
const clause = (id: string, order: number, en: string, slot: string | null, when: Record<string, string> | null): Clause => ({ id, order, en, es: '', scope: 'all', v: 1, retiredAt: null, retiredBy: null, slot, when })
const clauses: Clause[] = [
  clause('c1', 1, 'Placeholder words about {party}.', null, null),
  clause('c2', 2, 'Placeholder words: ask before a photo.', 'photos', { photos: 'ask' }),
  clause('c3', 3, 'Placeholder words: no photo at all.\nA second line, with a <mark> & more.', 'photos', { photos: 'none' }),
]
const paper: ContractPaper = { id: SOURCE, title: 'ZZ Test built paper', name: 'the ZZ Test built paper', between: 'Click Construction and {company}', revision: 3, publishedAt: '2026-11-20T00:00:00.000Z', settingsDef: def }

describe('the made-up settings list', () => {
  it('keeps every rule of a settings list', () => {
    expect(settingsDefProblems(def)).toEqual([])
  })
})

describe('where a kept paper came from', () => {
  it('is written as tags and read back the same', () => {
    const from = { sourceId: SOURCE, revision: 3, level: 'Strict', lang: 'en' as const }
    // A kept paper is a secrecy agreement by itself: the tick's own tag comes first (punch list #439).
    expect(keptTags(from)).toEqual(['secrecy', `kept-from:${SOURCE}`, 'kept-revision:3', 'kept-level:Strict'])
    expect(isSecrecyPaper(keptTags(from))).toBe(true)
    expect(keptFromTags(keptTags(from))).toEqual(from)
    expect(keptFromTags(['secrecy', ...keptTags({ ...from, lang: 'es' }), 'site'])).toEqual({ ...from, lang: 'es' })
  })
  it('a level with a comma in its name stays one tag', () => {
    expect(keptTags({ sourceId: SOURCE, revision: 1, level: 'Strict, east gate', lang: 'en' })).toContain('kept-level:Strict east gate')
  })
  it('a paper written by hand has none, and tags that do not hold read as none', () => {
    expect(keptFromTags(null)).toBeNull()
    expect(keptFromTags(['nda', 'site'])).toBeNull()
    expect(keptFromTags([`kept-from:not-an-id`, 'kept-revision:3', 'kept-level:Strict'])).toBeNull()
    expect(keptFromTags([`kept-from:${SOURCE}`, 'kept-revision:0', 'kept-level:Strict'])).toBeNull()
    expect(keptFromTags([`kept-from:${SOURCE}`, 'kept-revision:3'])).toBeNull()
  })
})

describe('the final pass: a clause changed by hand (punch list #451)', () => {
  const STD = { photos: 'ask' }
  const typed = { party: 'Sample Owner LLC' }

  it('keeps the changed words in place of the built ones, counts them, and says so in the tags and the line', () => {
    const plan = keepPlan({ paper, clauses, picks: STD, fields: typed, readRevision: 3, changed: { c2: '  Placeholder words, changed by hand.  ' } })
    expect(plan.entry?.book_body_html).toContain('<p><strong>2.</strong> Placeholder words, changed by hand.</p>')
    expect(plan.entry?.book_body_html).toContain('<p><strong>1.</strong> Placeholder words about Sample Owner LLC.</p>')
    expect(plan.entry?.tags).toEqual(['secrecy', `kept-from:${SOURCE}`, 'kept-revision:3', 'kept-level:Standard', 'kept-changed:1'])
    // An attorney read revision 3 as built. The changed words were never read, so the line does not say they were.
    // The paper kept here is ticked Secrecy agreement, so the line does not say a read is missing either (#457).
    expect(plan.read).toBe('unread')
    expect(plan.tone).toBeNull()
    expect(plan.line).toBe('Made from ZZ Test built paper, revision 3, at Standard. 1 clause was changed by hand.')
  })

  it('words that are empty, or the built words again, are no change: the paper reads as read', () => {
    const noChange: Array<Readonly<Record<string, string>> | null> = [null, {}, { c2: '   ' }, { c2: ' Placeholder words: ask before a photo. ' }, { 'not-a-clause': 'x' }]
    for (const changed of noChange) {
      const plan = keepPlan({ paper, clauses, picks: STD, fields: typed, readRevision: 3, changed })
      expect(plan.read).toBe('read')
      expect(plan.entry?.tags).not.toContain('kept-changed:1')
      expect(plan.line).toBe('Made from ZZ Test built paper, revision 3, at Standard. Read by an attorney.')
    }
  })

  it('reads the count back from a kept paper’s tags, so its row can say it', () => {
    const from = keptFromTags(['secrecy', `kept-from:${SOURCE}`, 'kept-revision:3', 'kept-level:Standard', 'kept-changed:2'])
    expect(from?.changed).toBe(2)
    expect(keptReadState(from!, { readRevision: 3 })).toBe('unread')
    expect(keptLine(from!, 'ZZ Test built paper', 'unread')).toBe('Made from ZZ Test built paper, revision 3, at Standard. 2 clauses were changed by hand. Not yet read by an attorney.')
    // A count that does not read is no count.
    expect(keptFromTags(['secrecy', `kept-from:${SOURCE}`, 'kept-revision:3', 'kept-level:Standard', 'kept-changed:x'])?.changed).toBeUndefined()
    expect(keptFromTags(keptTags({ sourceId: SOURCE, revision: 3, level: 'Standard', lang: 'en' }))?.changed).toBeUndefined()
  })

  it('says how many, and its words pass the plain-words rules', () => {
    expect(keptChangedWords(0)).toBe('')
    expect(keptChangedWords(null)).toBe('')
    expect(keptChangedWords(1)).toBe('1 clause was changed by hand.')
    expect(keptChangedWords(3)).toBe('3 clauses were changed by hand.')
    for (const line of [keptChangedWords(1), keptChangedWords(3)]) expect(plainWordsFailures(line), line).toEqual([])
  })

  it('counts only a clause that truly differs, in the base and in the exhibit', () => {
    const p = { clauses: [{ id: 'a', v: 1, n: 1, text: 'One.' }], exhibit: [{ id: 'b', v: 1, n: 2, text: 'Two.' }] }
    expect(withChangedClauses(p, { a: 'One.', b: 'Two, changed.' })).toEqual({ paper: { clauses: p.clauses, exhibit: [{ id: 'b', v: 1, n: 2, text: 'Two, changed.' }] }, changed: 1 })
    expect(withChangedClauses(p, null)).toEqual({ paper: p, changed: 0 })
  })
})

describe('the library’s Edit changes a kept paper’s words (punch list #451)', () => {
  const kept = ['secrecy', `kept-from:${SOURCE}`, 'kept-revision:3', 'kept-level:Standard']
  const html = (words: string) => ({ html: words, format: 'html' })

  it('marks a kept paper whose words the save changes, once', () => {
    const marked = tagsAfterLibraryEdit(kept, html('<p>Placeholder words.</p>'), html('<p>Placeholder words, typed over.</p>'))
    expect(marked).toEqual([...kept, 'kept-edited:1'])
    // A second change adds no second mark.
    expect(tagsAfterLibraryEdit(marked, html('<p>Placeholder words, typed over.</p>'), html('<p>Typed over again.</p>'))).toEqual(marked)
  })

  it('marks nothing when the words are the same: a space, a line break and a save of the name alone are no change', () => {
    expect(tagsAfterLibraryEdit(kept, html('<p>Placeholder words.</p>'), html('  <p>Placeholder   words.</p>\n'))).toEqual(kept)
    expect(tagsAfterLibraryEdit(kept, html('<p>One.</p>\n<p>Two.</p>'), html('<p>One.</p><p>Two.</p>'))).toEqual(kept)
    expect(tagsAfterLibraryEdit(kept, { html: null, format: null }, { html: '', format: '' })).toEqual(kept)
  })

  it('a change of format is a change of what the signer reads', () => {
    expect(tagsAfterLibraryEdit(kept, html('Placeholder words.'), { html: 'Placeholder words.', format: 'plain' })).toEqual([...kept, 'kept-edited:1'])
  })

  it('never marks a paper written by hand', () => {
    expect(tagsAfterLibraryEdit(['rules'], html('<p>One.</p>'), html('<p>Two.</p>'))).toEqual(['rules'])
    expect(tagsAfterLibraryEdit([], html('<p>One.</p>'), html('<p>Two.</p>'))).toEqual([])
  })

  it('the mark is never taken off: words typed back are still words nobody read as typed', () => {
    const marked = [...kept, 'kept-edited:1']
    expect(tagsAfterLibraryEdit(marked, html('<p>Typed over.</p>'), html('<p>Placeholder words.</p>'))).toEqual(marked)
  })

  it('a marked paper is not read by an attorney, whatever the built paper’s mark says', () => {
    const from = keptFromTags([...kept, 'kept-edited:1'])
    expect(from?.edited).toBe(true)
    expect(keptReadState(from!, { readRevision: 3 })).toBe('unread')
    expect(keptReadState(keptFromTags(kept)!, { readRevision: 3 })).toBe('read')
    expect(keptFromTags(kept)?.edited).toBeUndefined()
    // A built paper that is gone still reads as gone.
    expect(keptReadState(from!, null)).toBe('gone')
  })

  it('the line and the library’s row say so, after a clause changed by hand', () => {
    const from = keptFromTags([...kept, 'kept-changed:2', 'kept-edited:1'])!
    expect(keptLine(from, 'ZZ Test built paper', 'unread')).toBe('Made from ZZ Test built paper, revision 3, at Standard. 2 clauses were changed by hand. Its words were changed in the Contract library. Not yet read by an attorney.')
    expect(keptRowWords({ tags: [...kept, 'kept-edited:1'] }, [{ id: SOURCE, document_name: 'ZZ Test built paper' }])).toBe('Made from ZZ Test built paper, revision 3, at Standard. Its words were changed in the Contract library.')
    expect(keptRowWords({ tags: kept }, [{ id: SOURCE, document_name: 'ZZ Test built paper' }])).toBe('Made from ZZ Test built paper, revision 3, at Standard.')
    expect(keptEditedWords(true)).toBe(KEPT_EDITED_WORDS)
    expect(keptEditedWords(false)).toBe('')
    expect(plainWordsFailures(KEPT_EDITED_WORDS)).toEqual([])
  })

  it('the mark is a kept tag: the Tags box never shows it, a save carries it, and it reads back', () => {
    const marked = [...kept, 'kept-edited:1', 'site']
    expect(tagsWithoutKept(marked)).toEqual(['secrecy', 'site'])
    expect(keptTagsOf(marked)).toContain('kept-edited:1')
    expect(withKeptTags(['secrecy', 'site', 'north'], marked)).toEqual(['secrecy', 'site', 'north', `kept-from:${SOURCE}`, 'kept-revision:3', 'kept-level:Standard', 'kept-edited:1'])
    expect(keptTags({ sourceId: SOURCE, revision: 3, level: 'Standard', lang: 'en', edited: true })).toEqual([...kept, 'kept-edited:1'])
  })

  it('a kept paper picked for a site reads as not yet read once it is marked', () => {
    const book = [
      { id: SOURCE, document_name: 'ZZ Test built paper', read_revision: 3 },
      { id: 'k1', document_name: 'ZZ Test kept paper', tags: kept },
      { id: 'k2', document_name: 'ZZ Test kept paper, typed over', tags: [...kept, 'kept-edited:1'] },
    ]
    expect(keptPaperOf(book[1]!, book)?.read).toBe('read')
    const edited = keptPaperOf(book[2]!, book)
    expect(edited?.read).toBe('unread')
    // It no longer reads as read by an attorney. Ticked Secrecy agreement, it does not say a read is missing (#457).
    expect(edited?.tone).toBeNull()
    expect(edited?.line).toBe('Made from ZZ Test built paper, revision 3, at Standard. Its words were changed in the Contract library.')
    // The builder's window offers the read one first.
    expect(keptPapersAtLevel(book, SOURCE, 'Standard').map((k) => k.id)).toEqual(['k1', 'k2'])
  })
})

describe('the attorney’s read', () => {
  it('is the built paper’s mark on the very revision the words were kept from', () => {
    expect(keptReadState({ revision: 3 }, { readRevision: 3 })).toBe('read')
    expect(keptReadState({ revision: 3 }, { readRevision: 2 })).toBe('unread')
    expect(keptReadState({ revision: 3 }, { readRevision: 4 })).toBe('unread')
    expect(keptReadState({ revision: 3 }, { readRevision: null })).toBe('unread')
    expect(keptReadState({ revision: 3 }, null)).toBe('gone')
  })
  it('is said on the paper’s line, with the paper, the revision and the level', () => {
    const from = { sourceId: SOURCE, revision: 3, level: 'Strict', lang: 'en' as const }
    expect(keptLine(from, 'ZZ Test built paper', 'read')).toBe('Made from ZZ Test built paper, revision 3, at Strict. Read by an attorney.')
    expect(keptLine(from, 'ZZ Test built paper', 'unread')).toBe('Made from ZZ Test built paper, revision 3, at Strict. Not yet read by an attorney.')
    expect(keptLine(from, null, 'gone')).toBe('Made from revision 3, at Strict. The paper it was made from is no longer in the library.')
  })
  it('the words pass the plain-words rules', () => {
    const from = { sourceId: SOURCE, revision: 3, level: 'Strict', lang: 'en' as const }
    for (const words of [...Object.values(KEPT_WORDS), keptLine(from, 'ZZ Test built paper', 'read'), keptLine(from, 'ZZ Test built paper', 'unread'), keptLine(from, null, 'gone')]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('the name a kept paper starts with', () => {
  it('says the built paper, the level and the day it was kept', () => {
    expect(keptPaperName('ZZ Test built paper', 'Strict', '2026-11-28')).toBe('ZZ Test built paper, Strict, kept Nov 28')
    expect(keptPaperName('ZZ Test built paper', 'Strict', null)).toBe('ZZ Test built paper, Strict, kept')
    expect(keptPaperName('ZZ Test built paper', 'Strict', '2026-11-28', [], 'es')).toBe('ZZ Test built paper, Strict, Spanish, kept Nov 28')
  })
  it('takes a number when the library already holds that name', () => {
    const first = 'ZZ Test built paper, Strict, kept Nov 28'
    expect(keptPaperName('ZZ Test built paper', 'Strict', '2026-11-28', [first.toUpperCase()])).toBe(`${first} (2)`)
    expect(keptPaperName('ZZ Test built paper', 'Strict', '2026-11-28', [first, `${first} (2)`])).toBe(`${first} (3)`)
  })
})

describe('keepPlan', () => {
  it('keeps the builder’s own words for the picks, numbered, under a heading, with every mark escaped', () => {
    const plan = keepPlan({ paper, clauses, picks: { photos: 'none' }, fields: { party: 'Ridgeway Builders' }, readRevision: 3, todayYmd: '2026-11-28' })
    expect(plan.problem).toBeNull()
    expect(plan.level).toBe('Strict')
    expect(plan.aligned).toBe('Aligned with private research labs')
    expect(plan.read).toBe('read')
    expect(plan.line).toBe('Made from ZZ Test built paper, revision 3, at Strict. Read by an attorney.')
    expect(plan.clauses).toBe(2)
    expect(plan.entry).toEqual({
      document_name: 'ZZ Test built paper, Strict, kept Nov 28',
      book_body_html: ['<h2>ZZ Test built paper</h2>', '<p><strong>1.</strong> Placeholder words about Ridgeway Builders.</p>', '<p><strong>2.</strong> Placeholder words: no photo at all.<br>A second line, with a &lt;mark&gt; &amp; more.</p>'].join('\n'),
      book_body_format: 'html',
      audience: 'staff',
      tags: ['secrecy', `kept-from:${SOURCE}`, 'kept-revision:3', 'kept-level:Strict'],
    })
    // The between line names one company. A kept paper is the same words for everyone, so it is not in the body.
    expect(plan.entry?.book_body_html).not.toContain('Click Construction and')
  })
  it('another level keeps other words, and the name typed over the first one is the name kept', () => {
    const plan = keepPlan({ paper, clauses, picks: { photos: 'ask' }, fields: { party: 'Ridgeway Builders' }, readRevision: 3, name: '  ZZ Test site paper  ', taken: ['ZZ Test site paper'] })
    expect(plan.level).toBe('Standard')
    expect(plan.entry?.document_name).toBe('ZZ Test site paper')
    expect(plan.entry?.book_body_html).toContain('<p><strong>2.</strong> Placeholder words: ask before a photo.</p>')
    expect(plan.entry?.tags).toContain('kept-level:Standard')
  })
  it('a paper no attorney has read is not held, and its line says nothing of a read (punch list #457, call 8)', () => {
    const plan = keepPlan({ paper, clauses, picks: { photos: 'none' }, fields: { party: 'Ridgeway Builders' }, readRevision: 2, todayYmd: '2026-11-28' })
    expect(plan.problem).toBeNull()
    expect(plan.entry).not.toBeNull()
    expect(plan.read).toBe('unread')
    expect(plan.tone).toBeNull()
    expect(plan.line).toBe('Made from ZZ Test built paper, revision 3, at Strict.')
    expect(plan.line.toLowerCase()).not.toContain('attorney')
  })
  it('a blank with no value holds it, in the builder’s own words, and nothing is written', () => {
    const plan = keepPlan({ paper, clauses, picks: { photos: 'none' }, fields: {}, readRevision: 3 })
    expect(plan.entry).toBeNull()
    expect(plan.problem).toBe('Clause 1 has a blank with no value: Party.')
    expect(plan.level).toBe('Strict')
  })
  it('a setting unpicked, a draft, and a paper of plain words each hold it', () => {
    expect(keepPlan({ paper, clauses, picks: null, readRevision: 3 }).entry).toBeNull()
    expect(keepPlan({ paper, clauses, picks: null, readRevision: 3 }).problem).toBeTruthy()
    expect(keepPlan({ paper: { ...paper, revision: 0 }, clauses, picks: { photos: 'none' }, fields: { party: 'Ridgeway Builders' }, readRevision: null }).problem).toBe('The ZZ Test built paper is a draft. Publish it before it goes.')
    expect(keepPlan({ paper: { ...paper, settingsDef: null }, clauses, picks: null, readRevision: null }).problem).toBe('ZZ Test built paper is not built from settings. It is a paper of plain words already.')
  })
  it('the body alone is the heading and the clauses, each under its number', () => {
    expect(keptBodyHtml({ title: 'A & B', clauses: [{ id: 'x', v: 1, n: 1, text: ' One. ' }], exhibit: [{ id: 'y', v: 1, n: 2, text: 'Two.' }] })).toBe('<h2>A &amp; B</h2>\n<p><strong>1.</strong> One.</p>\n<p><strong>2.</strong> Two.</p>')
  })
})

describe('the kept papers a library holds', () => {
  const tags = (revision: number, level: string) => [`kept-from:${SOURCE}`, `kept-revision:${revision}`, `kept-level:${level}`]
  const book: KeptBookRow[] = [
    { id: SOURCE, document_name: 'ZZ Test built paper', tags: [], revision: 3, read_revision: 2 },
    { id: 'k1', document_name: 'Kept at rev 3', tags: tags(3, 'Strict') },
    { id: 'k2', document_name: 'Kept at rev 2', tags: tags(2, 'Strict') },
    { id: 'k3', document_name: 'Kept at Standard', tags: tags(2, 'Standard') },
    { id: 'h1', document_name: 'Written by hand', tags: ['nda'] },
  ]
  // Punch list #457, call 8: the line comes off a paper ticked Secrecy agreement alone. Every other paper keeps it.
  it('a paper ticked Secrecy agreement never says a read is missing, read or gone it says as before', () => {
    const ticked = (row: KeptBookRow): KeptBookRow => ({ ...row, tags: ['secrecy', ...(row.tags ?? [])] })
    const unread = keptPaperOf(ticked(book[1]!), book)
    expect(unread).toMatchObject({ read: 'unread', tone: null, line: 'Made from ZZ Test built paper, revision 3, at Strict.' })
    const read = keptPaperOf(ticked(book[2]!), book)
    expect(read).toMatchObject({ read: 'read', tone: 'read', line: 'Made from ZZ Test built paper, revision 2, at Strict. Read by an attorney.' })
    const gone = keptPaperOf(ticked(book[1]!), book.slice(1))
    expect(gone).toMatchObject({ read: 'gone', tone: 'unread' })
    expect(gone?.line).toContain('no longer in the library')
    // The same paper with no tick says it, in amber, as it did.
    expect(keptPaperOf(book[1]!, book)).toMatchObject({ tone: 'unread' })
    expect(keptLine({ sourceId: SOURCE, revision: 3, level: 'Strict', lang: 'en' }, 'ZZ Test built paper', 'unread', true)).toBe('Made from ZZ Test built paper, revision 3, at Strict.')
    expect(keptLine({ sourceId: SOURCE, revision: 3, level: 'Strict', lang: 'en' }, 'ZZ Test built paper', 'unread', false)).toBe('Made from ZZ Test built paper, revision 3, at Strict. Not yet read by an attorney.')
  })
  it('each says where it came from, and a paper written by hand says nothing', () => {
    expect(keptPaperOf(book[1]!, book)).toEqual({ id: 'k1', name: 'Kept at rev 3', from: { sourceId: SOURCE, revision: 3, level: 'Strict', lang: 'en' }, read: 'unread', tone: 'unread', line: 'Made from ZZ Test built paper, revision 3, at Strict. Not yet read by an attorney.' })
    expect(keptPaperOf(book[2]!, book)?.read).toBe('read')
    expect(keptPaperOf(book[4]!, book)).toBeNull()
    expect(keptPaperOf(book[0]!, book)).toBeNull()
  })
  it('the built paper gone from the library is said, not guessed', () => {
    const k = keptPaperOf(book[1]!, book.slice(1))
    expect(k?.read).toBe('gone')
    expect(k?.line).toBe('Made from revision 3, at Strict. The paper it was made from is no longer in the library.')
  })
  it('at one level, the ones an attorney read come first, then the newest revision', () => {
    expect(keptPapersAtLevel(book, SOURCE, 'strict').map((k) => k.id)).toEqual(['k2', 'k1'])
    expect(keptPapersAtLevel(book, SOURCE, 'Standard').map((k) => k.id)).toEqual(['k3'])
    expect(keptPapersAtLevel(book, SOURCE, 'Elevated')).toEqual([])
    expect(keptPapersAtLevel(book, SOURCE, 'Strict', 'es')).toEqual([])
  })
  it('the mark put on a revision later reads on every paper kept from it', () => {
    const later = book.map((b) => (b.id === SOURCE ? { ...b, read_revision: 3 } : b))
    expect(keptPapersAtLevel(later, SOURCE, 'Strict').map((k) => `${k.id} ${k.read}`)).toEqual(['k1 read', 'k2 unread'])
  })
})

describe('a kept paper’s tags, said in words on its library row (row 16 of the sheet of 2026-11-29)', () => {
  const SRC = '7f3a2c1e-9b44-4d0a-8c1f-5e2d6a0b9c13'
  const from = { sourceId: SRC, revision: 4, level: 'Strict', lang: 'en' as const }
  const tags = [...keptTags(from), 'site']

  it('the Tags box and the row’s chips hold the office’s tags, never a kept paper’s own', () => {
    expect(tagsWithoutKept(tags)).toEqual(['secrecy', 'site'])
    expect(keptTagsOf(tags)).toEqual([`kept-from:${SRC}`, 'kept-revision:4', 'kept-level:Strict'])
    expect(tagsWithoutKept(['KEPT-Level:Strict', ' kept-lang:es ', 'kept', 'kept-safe'])).toEqual(['kept', 'kept-safe'])
    expect(tagsWithoutKept(null)).toEqual([])
    expect(keptTagsOf(undefined)).toEqual([])
  })

  it('a save from the Edit window keeps where the paper came from, whatever the box held', () => {
    expect(withKeptTags(['secrecy', 'site', 'new'], tags)).toEqual(['secrecy', 'site', 'new', `kept-from:${SRC}`, 'kept-revision:4', 'kept-level:Strict'])
    // Emptied, the box still cannot take them off, and what comes back reads as the same kept paper.
    expect(keptFromTags(withKeptTags([], tags))).toEqual(from)
  })

  it('a kept tag typed by hand is not saved, on a paper kept from nothing or from something', () => {
    expect(withKeptTags(['rules', 'kept-revision:9'], null)).toEqual(['rules'])
    expect(withKeptTags(['kept-revision:9'], tags)).toEqual([`kept-from:${SRC}`, 'kept-revision:4', 'kept-level:Strict'])
  })

  it('the row says where the words came from, by the built paper’s name', () => {
    const book = [{ id: SRC, document_name: 'Site Secrecy Agreement' }]
    expect(keptRowWords({ tags }, book)).toBe('Made from Site Secrecy Agreement, revision 4, at Strict.')
    expect(keptRowWords({ tags }, book)).toBe(keptMadeFrom(from, 'Site Secrecy Agreement'))
    // The lists that ask for a paper say the same first sentence, then the attorney's read.
    expect(keptLine(from, 'Site Secrecy Agreement', 'read').startsWith(keptRowWords({ tags }, book)!)).toBe(true)
  })

  it('a paper with a clause changed by hand keeps that through an Edit, and its row says it', () => {
    const changedTags = [...tags, 'kept-changed:2']
    const book = [{ id: SRC, document_name: 'Site Secrecy Agreement' }]
    // The Edit window's save cannot take the mark off: it is a kept tag like the other three.
    expect(tagsWithoutKept(changedTags)).toEqual(['secrecy', 'site'])
    expect(keptFromTags(withKeptTags(['secrecy'], changedTags))).toEqual({ ...from, changed: 2 })
    expect(keptRowWords({ tags: changedTags }, book)).toBe(`Made from Site Secrecy Agreement, revision 4, at Strict. ${keptChangedWords(2)}`)
    expect(keptRowWords({ tags: changedTags }, [])).toBe(`Made from revision 4, at Strict. ${keptChangedWords(2)} ${KEPT_WORDS.gone}`)
    // The lists that ask for a paper still open with the row's words.
    expect(keptLine({ ...from, changed: 2 }, 'Site Secrecy Agreement', 'unread').startsWith(keptRowWords({ tags: changedTags }, book)!)).toBe(true)
  })

  it('says so when the built paper has left the library, and nothing for a paper written by hand', () => {
    expect(keptRowWords({ tags }, [])).toBe(`Made from revision 4, at Strict. ${KEPT_WORDS.gone}`)
    expect(keptRowWords({ tags: ['secrecy', 'site'] }, [])).toBeNull()
    expect(keptRowWords({ tags: null }, [])).toBeNull()
  })
})
