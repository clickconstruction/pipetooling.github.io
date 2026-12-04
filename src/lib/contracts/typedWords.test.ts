import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import type { ContractBookTemplateDocument } from './contractsLibraryIo'
import type { LibraryFormFields } from './libraryUnsaved'
import {
  TYPED_WORDS_ASIDE_DAYS,
  TYPED_WORDS,
  asideEndsAt,
  bringBack,
  forgetLive,
  forgetPaper,
  formatTypedWordsDay,
  formatTypedWordsTime,
  formatTypedWordsWhen,
  keepLive,
  paperFormFields,
  paperSavedSince,
  parseTypedWords,
  putAside,
  readTypedWordsStore,
  typedWordsStorageKey,
  wordsMayBeKept,
  wordsToOpenOn,
  writeTypedWordsStore,
  type TypedWords,
  type TypedWordsStorage,
  type TypedWordsStore,
} from './typedWords'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-12-04T14:14:00.000Z')

const row = (over: Partial<ContractBookTemplateDocument> = {}): ContractBookTemplateDocument => ({
  id: 'p1',
  template_id: 't1',
  document_name: 'ZZ Test site rules',
  sequence_order: 0,
  book_body_html: 'First words.',
  book_body_format: 'plain',
  tags: ['yard'],
  canonical_document_url: null,
  updated_at: '2026-12-01T10:00:00.000Z',
  book_version_date: null,
  audience: 'staff',
  ...over,
})

const fields = (over: Partial<LibraryFormFields> = {}): LibraryFormFields => ({ ...paperFormFields(row()), ...over })

const typed = (over: Partial<LibraryFormFields> = {}, keptAt = '2026-12-04T14:14:00.000Z'): TypedWords => ({
  fields: fields(over),
  keptAt,
  paperStamp: '2026-12-01T10:00:00.000Z',
})

/** A computer's store, held in a map. */
function fakeStorage(start: Record<string, string> = {}): TypedWordsStorage & { held: Map<string, string> } {
  const held = new Map(Object.entries(start))
  return {
    held,
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  }
}

describe('paperFormFields', () => {
  it('reads a paper as its Edit form opens on it', () => {
    expect(paperFormFields(row({ canonical_document_url: '  https://example.com/a  ', book_version_date: '2026-11-30' }))).toEqual({
      name: 'ZZ Test site rules',
      body: 'First words.',
      format: 'plain',
      tags: 'yard',
      audience: 'staff',
      secrecy: false,
      link: 'https://example.com/a',
      versionDate: '2026-11-30',
      template: false,
      secrecyWho: '',
    })
  })

  it('opens on who signs a ticked paper, and on nothing where nobody chose or the tick is off (punch list #457)', () => {
    expect(paperFormFields(row({ tags: ['secrecy', 'secrecy-outside-company', 'yard'] }))).toMatchObject({ secrecy: true, secrecyWho: 'outside', tags: 'yard' })
    expect(paperFormFields(row({ tags: ['secrecy', 'yard'] }))).toMatchObject({ secrecy: true, secrecyWho: '', tags: 'yard' })
    expect(paperFormFields(row({ tags: ['secrecy-outside-company', 'yard'] }))).toMatchObject({ secrecy: false, secrecyWho: '', tags: 'yard' })
  })

  it('keeps the tick out of the Tags box and reads an unknown audience as staff', () => {
    const read = paperFormFields(row({ tags: ['secrecy', 'yard'], audience: null, book_body_html: null }))
    expect(read.secrecy).toBe(true)
    expect(read.tags).toBe('yard')
    expect(read.audience).toBe('staff')
    expect(read.body).toBe('')
  })
})

describe('wordsMayBeKept', () => {
  it('keeps a plain paper and never a secrecy paper, by its own tag or by the form’s tick', () => {
    expect(wordsMayBeKept(['yard'], { secrecy: false })).toBe(true)
    expect(wordsMayBeKept(['secrecy'], { secrecy: false })).toBe(false)
    expect(wordsMayBeKept(['yard'], { secrecy: true })).toBe(false)
    expect(wordsMayBeKept(null, { secrecy: false })).toBe(true)
  })
})

describe('parseTypedWords', () => {
  it('reads back what was written', () => {
    const store: TypedWordsStore = { p1: { live: typed({ body: 'New words.' }) }, p2: { aside: { ...typed({ body: 'Aside.' }), asideAt: '2026-12-03T10:00:00.000Z' } } }
    expect(parseTypedWords(JSON.stringify(store), NOW)).toEqual(store)
  })

  it('holds nothing for words that cannot be read', () => {
    expect(parseTypedWords(null, NOW)).toEqual({})
    expect(parseTypedWords('', NOW)).toEqual({})
    expect(parseTypedWords('{not json', NOW)).toEqual({})
    expect(parseTypedWords('[1,2]', NOW)).toEqual({})
    expect(parseTypedWords('"words"', NOW)).toEqual({})
  })

  it('leaves out a set with a box missing, a tick that is no tick or a time that is no time', () => {
    const good = typed({ body: 'New words.' })
    const raw = {
      a: { live: { ...good, fields: { ...good.fields, body: 7 } } },
      b: { live: { ...good, fields: { ...good.fields, secrecy: 'yes' } } },
      c: { live: { ...good, keptAt: 'soon' } },
      d: { live: good },
      e: 'words',
      f: {},
    }
    expect(Object.keys(parseTypedWords(JSON.stringify(raw), NOW))).toEqual(['d'])
  })

  it('drops a set put aside thirty days ago and keeps one put aside a day less', () => {
    const at = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString()
    const raw = {
      old: { aside: { ...typed(), asideAt: at(TYPED_WORDS_ASIDE_DAYS) } },
      young: { aside: { ...typed(), asideAt: at(TYPED_WORDS_ASIDE_DAYS - 1) } },
      both: { live: typed({ body: 'Live.' }), aside: { ...typed(), asideAt: at(45) } },
    }
    const read = parseTypedWords(JSON.stringify(raw), NOW)
    expect(read.old).toBeUndefined()
    expect(read.young?.aside).toBeDefined()
    expect(read.both).toEqual({ live: typed({ body: 'Live.' }) })
  })
})

describe('the computer’s store', () => {
  it('is named by person, so two people at one computer read their own', () => {
    expect(typedWordsStorageKey('u1')).not.toBe(typedWordsStorageKey('u2'))
    const storage = fakeStorage()
    writeTypedWordsStore(storage, 'u1', { p1: { live: typed({ body: 'Mine.' }) } })
    expect(readTypedWordsStore(storage, 'u2', NOW)).toEqual({})
    expect(readTypedWordsStore(storage, 'u1', NOW).p1?.live?.fields.body).toBe('Mine.')
  })

  it('takes its own name away when nothing is kept', () => {
    const storage = fakeStorage()
    writeTypedWordsStore(storage, 'u1', { p1: { live: typed() } })
    expect(storage.held.size).toBe(1)
    expect(writeTypedWordsStore(storage, 'u1', {})).toBe(true)
    expect(storage.held.size).toBe(0)
  })

  it('holds nothing and says so when the computer has no store or refuses', () => {
    expect(readTypedWordsStore(null, 'u1', NOW)).toEqual({})
    expect(writeTypedWordsStore(null, 'u1', { p1: { live: typed() } })).toBe(false)
    const refusing: TypedWordsStorage = {
      getItem: () => {
        throw new Error('refused')
      },
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {
        throw new Error('refused')
      },
    }
    expect(readTypedWordsStore(refusing, 'u1', NOW)).toEqual({})
    expect(writeTypedWordsStore(refusing, 'u1', { p1: { live: typed() } })).toBe(false)
  })
})

describe('keepLive and forgetLive', () => {
  it('keeps a form’s words and leaves a set put aside where it is', () => {
    const aside = { ...typed({ body: 'Aside.' }), asideAt: '2026-12-03T10:00:00.000Z' }
    const kept = keepLive({ p1: { aside } }, 'p1', typed({ body: 'New words.' }))
    expect(kept.p1).toEqual({ aside, live: typed({ body: 'New words.' }) })
  })

  it('changes nothing for the same words again, so the time they were typed holds', () => {
    const store = keepLive({}, 'p1', typed({ body: 'New words.' }, '2026-12-04T09:00:00.000Z'))
    const again = keepLive(store, 'p1', typed({ body: 'New words.' }, '2026-12-04T14:14:00.000Z'))
    expect(again).toBe(store)
    expect(again.p1?.live?.keptAt).toBe('2026-12-04T09:00:00.000Z')
  })

  it('forgets the live set alone', () => {
    const aside = { ...typed({ body: 'Aside.' }), asideAt: '2026-12-03T10:00:00.000Z' }
    expect(forgetLive({ p1: { live: typed(), aside } }, 'p1')).toEqual({ p1: { aside } })
    expect(forgetLive({ p1: { live: typed() } }, 'p1')).toEqual({})
    const none: TypedWordsStore = { p2: { live: typed() } }
    expect(forgetLive(none, 'p1')).toBe(none)
  })

  it('forgets a paper whole', () => {
    const aside = { ...typed({ body: 'Aside.' }), asideAt: '2026-12-03T10:00:00.000Z' }
    expect(forgetPaper({ p1: { live: typed(), aside }, p2: { live: typed() } }, 'p1')).toEqual({ p2: { live: typed() } })
  })
})

describe('putAside and bringBack', () => {
  it('puts the form’s words aside and leaves nothing live', () => {
    const store = putAside({ p1: { live: typed({ body: 'New words.' }) } }, 'p1', typed({ body: 'New words.' }), '2026-12-04T15:00:00.000Z')
    expect(store.p1).toEqual({ aside: { ...typed({ body: 'New words.' }), asideAt: '2026-12-04T15:00:00.000Z' } })
  })

  it('brings them back to a form that holds nothing of its own, and nothing is left aside', () => {
    const start = putAside({}, 'p1', typed({ body: 'New words.' }), '2026-12-04T15:00:00.000Z')
    const back = bringBack(start, 'p1', null, '2026-12-05T08:00:00.000Z')
    expect(back.words).toEqual(typed({ body: 'New words.' }))
    expect(back.store).toEqual({ p1: { live: typed({ body: 'New words.' }) } })
  })

  it('swaps with a form that holds unsaved words, so neither set is lost', () => {
    const start = putAside({}, 'p1', typed({ body: 'First try.' }), '2026-12-04T15:00:00.000Z')
    const back = bringBack(start, 'p1', typed({ body: 'Second try.' }), '2026-12-05T08:00:00.000Z')
    expect(back.words?.fields.body).toBe('First try.')
    expect(back.store.p1?.aside?.fields.body).toBe('Second try.')
    expect(back.store.p1?.aside?.asideAt).toBe('2026-12-05T08:00:00.000Z')
    expect(back.store.p1?.live?.fields.body).toBe('First try.')
  })

  it('brings nothing back where nothing is aside', () => {
    const store: TypedWordsStore = { p1: { live: typed() } }
    expect(bringBack(store, 'p1', null, '2026-12-05T08:00:00.000Z')).toEqual({ store, words: null })
  })
})

describe('wordsToOpenOn', () => {
  it('opens on the paper’s own words when nothing is kept', () => {
    expect(wordsToOpenOn({}, row())).toEqual({ own: paperFormFields(row()), kept: null, stale: false, paperSavedSince: false })
  })

  it('opens on kept words that differ from the paper', () => {
    const open = wordsToOpenOn({ p1: { live: typed({ body: 'New words.' }) } }, row())
    expect(open.kept?.fields.body).toBe('New words.')
    expect(open.own.body).toBe('First words.')
    expect(open.stale).toBe(false)
    expect(open.paperSavedSince).toBe(false)
  })

  it('reads kept words that match the paper as stale: the paper was saved with them elsewhere', () => {
    const open = wordsToOpenOn({ p1: { live: typed({ body: 'First words.' }) } }, row())
    expect(open.kept).toBeNull()
    expect(open.stale).toBe(true)
  })

  it('brings nothing back to a paper that is a secrecy paper now', () => {
    const open = wordsToOpenOn({ p1: { live: typed({ body: 'New words.' }) } }, row({ tags: ['secrecy'] }))
    expect(open.kept).toBeNull()
    expect(open.stale).toBe(true)
    expect(open.own.secrecy).toBe(true)
  })

  it('says when the paper was saved after the words were kept', () => {
    const open = wordsToOpenOn({ p1: { live: typed({ body: 'New words.' }) } }, row({ updated_at: '2026-12-04T16:00:00.000Z', book_body_html: 'Their words.' }))
    expect(open.paperSavedSince).toBe(true)
  })
})

describe('paperSavedSince', () => {
  it('is false when either stamp is not known', () => {
    expect(paperSavedSince({ paperStamp: null }, { updated_at: '2026-12-04T16:00:00.000Z' })).toBe(false)
    expect(paperSavedSince({ paperStamp: '2026-12-01T10:00:00.000Z' }, { updated_at: null })).toBe(false)
    expect(paperSavedSince({ paperStamp: '2026-12-01T10:00:00.000Z' }, { updated_at: '2026-12-01T10:00:00.000Z' })).toBe(false)
  })
})

describe('the times a person reads', () => {
  const utc = { timeZone: 'UTC' }

  it('says when words were kept, the time alone, and the day a set put aside ends', () => {
    expect(formatTypedWordsWhen('2026-12-04T14:14:00.000Z', utc)).toBe('Dec 4 at 2:14 PM')
    expect(formatTypedWordsTime('2026-12-04T14:14:00.000Z', utc)).toBe('2:14 PM')
    expect(formatTypedWordsDay(asideEndsAt('2026-12-04T14:14:00.000Z'), utc)).toBe('Jan 3')
  })
})

describe('the words', () => {
  it('are plain words', () => {
    const sentences = [
      `${TYPED_WORDS.rowLive}.`,
      `${TYPED_WORDS.rowAside}.`,
      `${TYPED_WORDS.backLead} Dec 4 at 2:14 PM ${TYPED_WORDS.backTail}`,
      TYPED_WORDS.backWhy,
      TYPED_WORDS.backSavedSince,
      `${TYPED_WORDS.carryOn}.`,
      `${TYPED_WORDS.seeDiffer}.`,
      `${TYPED_WORDS.hideDiffer}.`,
      `${TYPED_WORDS.differList}.`,
      `${TYPED_WORDS.putAside}.`,
      TYPED_WORDS.putAsideHelp,
      `${TYPED_WORDS.asideLead} Dec 4 at 2:14 PM ${TYPED_WORDS.asideMid} Jan 3.`,
      `${TYPED_WORDS.bringBack}.`,
      TYPED_WORDS.bringBackSwap,
      `${TYPED_WORDS.quiet} ${TYPED_WORDS.quietAt} 2:14 PM.`,
      TYPED_WORDS.quietSecrecy,
      TYPED_WORDS.quietRefused,
    ]
    expect(plainWordsFailures(sentences.join(' '))).toEqual([])
  })

  it('name the days a set put aside is kept', () => {
    expect(TYPED_WORDS.putAsideHelp).toContain(`${TYPED_WORDS_ASIDE_DAYS} days`)
  })
})
