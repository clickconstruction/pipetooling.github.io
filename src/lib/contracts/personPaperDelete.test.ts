import { describe, expect, it } from 'vitest'
import { KEPT_PAPER_WORDS, personPaperDeletable, personPaperDeleteNote, personPaperIsKept } from './personPaperDelete'

describe('personPaperDeletable', () => {
  it('takes a paper never sent and one that waits', () => {
    expect(personPaperDeletable('unsent')).toBe(true)
    expect(personPaperDeletable('sent')).toBe(true)
  })
  it('never takes a signed paper, a received one or a status it does not know', () => {
    expect(personPaperDeletable('signed')).toBe(false)
    expect(personPaperDeletable('received')).toBe(false)
    expect(personPaperDeletable('')).toBe(false)
    expect(personPaperDeletable(null)).toBe(false)
  })
})

describe('personPaperIsKept', () => {
  it('is true for a signed and a received paper alone', () => {
    expect(['unsent', 'sent', 'signed', 'received', null].map(personPaperIsKept)).toEqual([false, false, true, true, false])
  })
})

describe('the words', () => {
  it('say a signed paper is kept, and what a delete does to a paper that is out', () => {
    expect(KEPT_PAPER_WORDS.line).toBe('A signed paper is kept. It cannot be deleted here.')
    expect(personPaperDeleteNote('sent')).toBe('This paper is out for signature. Deleting it ends its signing link, and it can no longer be signed.')
    expect(personPaperDeleteNote('unsent')).toBeNull()
    expect(personPaperDeleteNote('signed')).toBeNull()
  })
})
