import { describe, expect, it } from 'vitest'
import { BOX_GONE_WORDS, BOX_LOOKING_WORDS, BOX_OUT_OF_REACH_NEXT, BOX_OUT_OF_REACH_WORDS, BOX_SHUT_NEXT, BOX_SHUT_WORDS, boxReachOf, missingBoxWords } from './boxReach'

describe('boxReachOf', () => {
  it('takes the four words the database answers', () => {
    expect(['open', 'out_of_reach', 'shut', 'none'].map(boxReachOf)).toEqual(['open', 'out_of_reach', 'shut', 'none'])
  })
  it('answers null for anything else', () => {
    expect([null, undefined, '', 'gone', 1, { kind: 'open' }, ['open']].map(boxReachOf)).toEqual([null, null, null, null, null, null, null])
  })
})

describe('missingBoxWords', () => {
  it('says it is looking while the question is out', () => {
    expect(missingBoxWords({ asking: true, reach: null })).toEqual({ kind: 'looking', words: BOX_LOOKING_WORDS, next: null })
  })
  it('a box of a job the reader is not on says so and names the next step, and nothing of the job', () => {
    const w = missingBoxWords({ asking: false, reach: 'out_of_reach' })
    expect(w).toEqual({ kind: 'out_of_reach', words: BOX_OUT_OF_REACH_WORDS, next: BOX_OUT_OF_REACH_NEXT })
    expect(`${w.words} ${w.next}`).toBe('This box is on a job you are not on. Ask the office to add you to that job.')
  })
  it('a box of a job closed by unsigned papers says the papers come first', () => {
    expect(missingBoxWords({ asking: false, reach: 'shut' })).toEqual({ kind: 'shut', words: BOX_SHUT_WORDS, next: BOX_SHUT_NEXT })
  })
  it('a box that is gone, one the reader can read on another job, and an ask that failed all read as before', () => {
    for (const reach of ['none', 'open', null] as const) {
      expect(missingBoxWords({ asking: false, reach })).toEqual({ kind: 'gone', words: BOX_GONE_WORDS, next: null })
    }
  })
})
