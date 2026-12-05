import { describe, expect, it } from 'vitest'
import { ESTIMATE_FRESH_LINK_WORDS, ESTIMATE_LINK_EXPIRED_WORDS, ESTIMATE_LINK_MISSING_WORDS } from './estimateAcceptLinkWords'
import { plainWordsFailures } from './plainWords'

describe('the estimate accept page’s words for a link it cannot read', () => {
  it('keeps the expired sentence as it was', () => {
    expect(ESTIMATE_LINK_EXPIRED_WORDS).toBe('This link has expired. Reply to our email or call the office and we will send a fresh one.')
  })

  it('ends an address with no code in the next step (finding 963)', () => {
    expect(ESTIMATE_LINK_MISSING_WORDS).toBe('This link is missing required information. Reply to our email or call the office and we will send a fresh one.')
    expect(ESTIMATE_LINK_MISSING_WORDS.endsWith(ESTIMATE_FRESH_LINK_WORDS)).toBe(true)
  })

  it('reads as plain words', () => {
    for (const w of [ESTIMATE_LINK_EXPIRED_WORDS, ESTIMATE_LINK_MISSING_WORDS]) expect(plainWordsFailures(w), w).toEqual([])
  })
})
