import { describe, expect, it } from 'vitest'
import { REVIEW_PLACEHOLDER_WORDS, reviewFine, revisionRead } from './reviewFine'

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

describe('whether an attorney has read the paper as it stands', () => {
  it('is true only when the read mark is on the very revision', () => {
    expect(revisionRead({ revision: 4, readRevision: 4 })).toBe(true)
    expect(revisionRead({ revision: 4, readRevision: 3 })).toBe(false)
    expect(revisionRead({ revision: 4, readRevision: null })).toBe(false)
  })

  it('a paper with no clause has no revision to read', () => {
    expect(revisionRead({ revision: 0, readRevision: 0 })).toBe(false)
  })
})
