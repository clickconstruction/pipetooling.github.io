import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import type { ContractBookTemplateDocument } from './contractsLibraryIo'
import { HELD_SAVE_WORDS, SAVE_NOT_SENT_WORDS, paperHoldsForm, sameStamp, savePaperGone, saveVerdict } from './heldSave'
import type { LibraryFormFields } from './libraryUnsaved'

const row = (over: Partial<ContractBookTemplateDocument> = {}): ContractBookTemplateDocument => ({
  id: 'p1',
  template_id: 't1',
  document_name: 'ZZ Test site rules',
  sequence_order: 0,
  book_body_html: 'First words.',
  book_body_format: 'plain',
  tags: [],
  updated_at: '2026-12-04T14:00:00.000000+00:00',
  ...over,
})
const mine: LibraryFormFields = { name: 'ZZ Test site rules', body: 'My words.', format: 'plain', tags: '', audience: 'staff', secrecy: false, link: '', versionDate: '' }
const OPENED = '2026-12-04T14:00:00.000000+00:00'
const THEIRS = '2026-12-04T14:16:00.000000+00:00'

describe('sameStamp', () => {
  it('reads one moment written two ways as the same', () => {
    expect(sameStamp('2026-12-04T14:00:00+00:00', '2026-12-04T14:00:00.000Z')).toBe(true)
    expect(sameStamp(OPENED, OPENED)).toBe(true)
  })

  it('reads two moments as two, and an unknown one as no match', () => {
    expect(sameStamp(OPENED, THEIRS)).toBe(false)
    expect(sameStamp(null, OPENED)).toBe(false)
    expect(sameStamp(OPENED, undefined)).toBe(false)
    expect(sameStamp('soon', 'soon')).toBe(true)
    expect(sameStamp('soon', 'later')).toBe(false)
  })
})

describe('saveVerdict', () => {
  it('writes when the paper is as the form opened on it', () => {
    const fresh = row()
    expect(saveVerdict({ fresh, openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' })).toEqual({ kind: 'go', fresh })
  })

  it('holds a save over a paper saved again since', () => {
    const theirs = row({ updated_at: THEIRS, book_body_html: 'Their words.' })
    expect(saveVerdict({ fresh: theirs, openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' })).toEqual({ kind: 'held', theirs })
  })

  it('writes over the save the person was shown and agreed to', () => {
    const theirs = row({ updated_at: THEIRS, book_body_html: 'Their words.' })
    expect(saveVerdict({ fresh: theirs, openedStamp: OPENED, agreedStamp: THEIRS, mine, openedAudience: 'staff' }).kind).toBe('go')
  })

  it('holds again when the paper was saved once more after the one agreed to', () => {
    const newer = row({ updated_at: '2026-12-04T14:20:00.000000+00:00', book_body_html: 'Newer words.' })
    expect(saveVerdict({ fresh: newer, openedStamp: OPENED, agreedStamp: THEIRS, mine, openedAudience: 'staff' }).kind).toBe('held')
  })

  it('goes on when the paper already holds the form’s words: its own save landed with the answer lost', () => {
    const landed = row({ updated_at: THEIRS, book_body_html: 'My words.' })
    expect(saveVerdict({ fresh: landed, openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' }).kind).toBe('go')
    // The name or the format differing is another save.
    expect(saveVerdict({ fresh: row({ updated_at: THEIRS, book_body_html: 'My words.', document_name: 'ZZ Test other' }), openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' }).kind).toBe('held')
    expect(saveVerdict({ fresh: row({ updated_at: THEIRS, book_body_html: 'My words.', book_body_format: 'html' }), openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' }).kind).toBe('held')
  })

  it('leaves a paper the read did not find, or a stamp nobody knows, to the save itself', () => {
    expect(saveVerdict({ fresh: null, openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' })).toEqual({ kind: 'go', fresh: null })
    expect(saveVerdict({ fresh: row({ updated_at: null }), openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' }).kind).toBe('go')
    expect(saveVerdict({ fresh: row({ updated_at: THEIRS }), openedStamp: null, agreedStamp: null, mine, openedAudience: 'staff' }).kind).toBe('go')
  })
})

describe('a save that changed only a fact of the paper', () => {
  const landedWords = { updated_at: THEIRS, book_body_html: 'My words.' }

  it('is held: the paper’s history keeps no tag, link, tick or date', () => {
    for (const fact of [{ tags: ['north'] }, { tags: ['secrecy'] }, { canonical_document_url: 'https://example.com/paper' }, { book_version_date: '2026-12-01' }, { audience: 'sub' }] as Array<Partial<ContractBookTemplateDocument>>) {
      expect(saveVerdict({ fresh: row({ ...landedWords, ...fact }), openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' }).kind, JSON.stringify(fact)).toBe('held')
    }
  })

  it('goes on when every box reads as the form holds it, whatever the order of its tags', () => {
    const form: LibraryFormFields = { ...mine, tags: 'north, yard', secrecy: true, link: 'https://example.com/paper', versionDate: '2026-12-01' }
    const fresh = row({ ...landedWords, tags: ['secrecy', 'yard', 'north', 'copy-of:other'], canonical_document_url: ' https://example.com/paper ', book_version_date: '2026-12-01' })
    expect(paperHoldsForm(fresh, form, 'staff')).toBe(true)
    expect(saveVerdict({ fresh, openedStamp: OPENED, agreedStamp: null, mine: form, openedAudience: 'staff' }).kind).toBe('go')
  })

  it('holds for a save that only put the paper on the template shelf, or took it off', () => {
    expect(saveVerdict({ fresh: row({ ...landedWords, tags: ['shelf:template'] }), openedStamp: OPENED, agreedStamp: null, mine, openedAudience: 'staff' }).kind).toBe('held')
    expect(saveVerdict({ fresh: row(landedWords), openedStamp: OPENED, agreedStamp: null, mine: { ...mine, template: true }, openedAudience: 'staff' }).kind).toBe('held')
    expect(saveVerdict({ fresh: row({ ...landedWords, tags: ['shelf:template'] }), openedStamp: OPENED, agreedStamp: null, mine: { ...mine, template: true }, openedAudience: 'staff' }).kind).toBe('go')
  })

  it('reads the form’s own save, landed without its audience, as its own', () => {
    const form: LibraryFormFields = { ...mine, audience: 'sub' }
    // The save function wrote the words and the second call, the audience, did not land.
    expect(saveVerdict({ fresh: row(landedWords), openedStamp: OPENED, agreedStamp: null, mine: form, openedAudience: 'staff' }).kind).toBe('go')
    // An audience that is neither the form’s nor the one it opened on is another save’s.
    expect(saveVerdict({ fresh: row({ ...landedWords, audience: 'customer' }), openedStamp: OPENED, agreedStamp: null, mine: form, openedAudience: 'staff' }).kind).toBe('held')
  })
})

describe('the words', () => {
  it('are plain words', () => {
    const sentences = [
      `${HELD_SAVE_WORDS.lead} Dec 4 at 2:16 PM, ${HELD_SAVE_WORDS.leadTail}`,
      HELD_SAVE_WORDS.safe,
      `${HELD_SAVE_WORDS.saveOver}.`,
      HELD_SAVE_WORDS.saveOverHelp,
      `${HELD_SAVE_WORDS.seeBoth}.`,
      `${HELD_SAVE_WORDS.hideBoth}.`,
      `${HELD_SAVE_WORDS.theirs}.`,
      HELD_SAVE_WORDS.theirsNothing,
      HELD_SAVE_WORDS.theirsUnknown,
      `${HELD_SAVE_WORDS.mine}.`,
      HELD_SAVE_WORDS.mineNothing,
      `${HELD_SAVE_WORDS.keepCopy}.`,
      HELD_SAVE_WORDS.keepCopyHelp,
      SAVE_NOT_SENT_WORDS.offline,
      SAVE_NOT_SENT_WORDS.gone,
      SAVE_NOT_SENT_WORDS.goneCopy,
    ]
    expect(plainWordsFailures(sentences.join(' '))).toEqual([])
  })
})

describe('a save whose paper is gone (finding 907)', () => {
  it('reads the save function’s refusal, however it was thrown, and no other', () => {
    expect(savePaperGone({ message: 'Contract template document not found', code: 'P0001', details: null, hint: null })).toBe(true)
    expect(savePaperGone(new Error('Failed to update contract book entry: Contract template document not found'))).toBe(true)
    expect(savePaperGone({ message: 'Not allowed', code: 'P0001' })).toBe(false)
    expect(savePaperGone(new TypeError('Failed to fetch'))).toBe(false)
    expect(savePaperGone(null)).toBe(false)
  })
})
