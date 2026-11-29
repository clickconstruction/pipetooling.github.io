import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { SIGNER_DONE_WORDS, signerHasNoAppDoor } from './signerAfterSigning'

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
