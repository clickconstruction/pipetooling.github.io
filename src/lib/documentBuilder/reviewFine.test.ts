import { describe, expect, it } from 'vitest'
import { REVIEW_PLACEHOLDER_WORDS, reviewFine } from './reviewFine'

describe('the fine print at the foot of the builder’s review', () => {
  it('says the words are placeholders until an attorney has read the revision', () => {
    expect(reviewFine({ read: false, tickedAt: null })).toBe('Placeholder words, for an attorney to set.')
    expect(reviewFine({ read: false, tickedAt: 'Nov 28, 9:14 AM' })).toBe('Placeholder words, for an attorney to set. You ticked the disclaimer on Nov 28, 9:14 AM.')
  })

  it('leaves the placeholder line out once the revision is read, and keeps the tick', () => {
    expect(reviewFine({ read: true, tickedAt: 'Nov 28, 9:14 AM' })).toBe('You ticked the disclaimer on Nov 28, 9:14 AM.')
    expect(reviewFine({ read: true, tickedAt: 'Nov 28, 9:14 AM' })).not.toContain(REVIEW_PLACEHOLDER_WORDS)
  })

  it('draws nothing when the revision is read and no disclaimer was ticked', () => {
    expect(reviewFine({ read: true, tickedAt: null })).toBeNull()
  })
})
