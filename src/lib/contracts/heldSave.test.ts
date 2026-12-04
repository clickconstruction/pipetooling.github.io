import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import type { ContractBookTemplateDocument } from './contractsLibraryIo'
import { HELD_SAVE_WORDS, SAVE_NOT_SENT_WORDS, sameStamp, saveVerdict } from './heldSave'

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
const mine = { name: 'ZZ Test site rules', body: 'My words.', format: 'plain' }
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
    expect(saveVerdict({ fresh, openedStamp: OPENED, agreedStamp: null, mine })).toEqual({ kind: 'go', fresh })
  })

  it('holds a save over a paper saved again since', () => {
    const theirs = row({ updated_at: THEIRS, book_body_html: 'Their words.' })
    expect(saveVerdict({ fresh: theirs, openedStamp: OPENED, agreedStamp: null, mine })).toEqual({ kind: 'held', theirs })
  })

  it('writes over the save the person was shown and agreed to', () => {
    const theirs = row({ updated_at: THEIRS, book_body_html: 'Their words.' })
    expect(saveVerdict({ fresh: theirs, openedStamp: OPENED, agreedStamp: THEIRS, mine }).kind).toBe('go')
  })

  it('holds again when the paper was saved once more after the one agreed to', () => {
    const newer = row({ updated_at: '2026-12-04T14:20:00.000000+00:00', book_body_html: 'Newer words.' })
    expect(saveVerdict({ fresh: newer, openedStamp: OPENED, agreedStamp: THEIRS, mine }).kind).toBe('held')
  })

  it('goes on when the paper already holds the form’s words: its own save landed with the answer lost', () => {
    const landed = row({ updated_at: THEIRS, book_body_html: 'My words.' })
    expect(saveVerdict({ fresh: landed, openedStamp: OPENED, agreedStamp: null, mine }).kind).toBe('go')
    // The name or the format differing is another save.
    expect(saveVerdict({ fresh: row({ updated_at: THEIRS, book_body_html: 'My words.', document_name: 'ZZ Test other' }), openedStamp: OPENED, agreedStamp: null, mine }).kind).toBe('held')
    expect(saveVerdict({ fresh: row({ updated_at: THEIRS, book_body_html: 'My words.', book_body_format: 'html' }), openedStamp: OPENED, agreedStamp: null, mine }).kind).toBe('held')
  })

  it('leaves a paper the read did not find, or a stamp nobody knows, to the save itself', () => {
    expect(saveVerdict({ fresh: null, openedStamp: OPENED, agreedStamp: null, mine })).toEqual({ kind: 'go', fresh: null })
    expect(saveVerdict({ fresh: row({ updated_at: null }), openedStamp: OPENED, agreedStamp: null, mine }).kind).toBe('go')
    expect(saveVerdict({ fresh: row({ updated_at: THEIRS }), openedStamp: null, agreedStamp: null, mine }).kind).toBe('go')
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
      `${HELD_SAVE_WORDS.mine}.`,
      HELD_SAVE_WORDS.mineNothing,
      `${HELD_SAVE_WORDS.keepCopy}.`,
      HELD_SAVE_WORDS.keepCopyHelp,
      SAVE_NOT_SENT_WORDS.offline,
    ]
    expect(plainWordsFailures(sentences.join(' '))).toEqual([])
  })
})
