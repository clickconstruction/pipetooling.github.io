import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { SIGNER_DONE_WORDS, signerHasNoAppDoor, SIGNED_COPY_NOT_SENT_WORDS, SIGNED_COPY_SENT_WORDS, signedCopyWords } from './signerAfterSigning'

describe('signerHasNoAppDoor (finding 516)', () => {
  it('an outside signer and a customer are offered no press into the app', () => {
    expect(signerHasNoAppDoor('outside', false)).toBe(true)
    expect(signerHasNoAppDoor('customer', false)).toBe(true)
  })

  it('a person on a roster may have a login, so the page is as it was', () => {
    expect(signerHasNoAppDoor('sub', false)).toBe(false)
    expect(signerHasNoAppDoor('gc', false)).toBe(false)
  })

  it('a paper signed on the office’s device keeps the way back, which is the office’s', () => {
    expect(signerHasNoAppDoor('outside', true)).toBe(false)
    expect(signerHasNoAppDoor('customer', true)).toBe(false)
  })

  it('a page that does not know its audience is as it was', () => {
    expect(signerHasNoAppDoor(null, false)).toBe(false)
    expect(signerHasNoAppDoor(undefined, false)).toBe(false)
  })

  it('the words are plain', () => {
    expect(plainWordsFailures(SIGNER_DONE_WORDS)).toEqual([])
  })
})

describe('signedCopyWords: a signed copy is promised only when it went (finding 516)', () => {
  it('says the copy was emailed for sent, and never for any other answer', () => {
    expect(signedCopyWords('sent')).toBe('We emailed you a signed copy.')
    for (const answer of ['not_sent', 'pending', undefined, null, '', true, 'SENT', { sent: true }]) expect(signedCopyWords(answer), String(answer)).not.toBe(SIGNED_COPY_SENT_WORDS)
    expect(SIGNED_COPY_SENT_WORDS).toBe('We emailed you a signed copy.')
  })

  it('says no copy went, and whom to ask, when the function answers that none did (finding 722)', () => {
    expect(signedCopyWords('not_sent')).toBe('No copy was emailed to you. Ask the person who gave you this paper for one.')
    expect(SIGNED_COPY_NOT_SENT_WORDS).toBe(signedCopyWords('not_sent'))
    expect(plainWordsFailures(SIGNED_COPY_NOT_SENT_WORDS)).toEqual([])
  })

  it('says nothing when it does not know: the wait ran out, or the function is an older one', () => {
    for (const answer of ['pending', undefined, null, '', true, 'SENT', 'NOT_SENT', { sent: false }]) expect(signedCopyWords(answer), String(answer)).toBe('')
  })
})
