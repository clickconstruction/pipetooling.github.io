import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { plainSentence } from '../valuesInPlace'
import { SEALED_COPY_TABS, SEALED_COPY_TITLE, isSealedCopy, mayBeRobotCopy, sealedCopySourceRef, sealedCopyWords } from './robotCopySeal'

describe('a robot’s copy that is closed for now', () => {
  it('only a bid that may be a copy asks the server', () => {
    expect(mayBeRobotCopy({ twin_source_bid_id: 's1', project_name: 'Anything' })).toBe(true)
    expect(mayBeRobotCopy({ twin_source_bid_id: null, project_name: 'ZZ Shadow tower' })).toBe(true)
    expect(mayBeRobotCopy({ twin_source_bid_id: null, project_name: 'Tower' })).toBe(false)
    expect(mayBeRobotCopy({ project_name: 'ZZZ Corp' })).toBe(false)
    expect(mayBeRobotCopy(null)).toBe(false)
  })

  it('reads the server’s list, and nothing else as a seal', () => {
    expect(isSealedCopy('c1', ['c0', 'c1'])).toBe(true)
    expect(isSealedCopy('c1', ['c0'])).toBe(false)
    expect(isSealedCopy('c1', [])).toBe(false)
    expect(isSealedCopy('c1', null)).toBe(false)
    expect(isSealedCopy('c1', 'c1')).toBe(false)
    expect(isSealedCopy(null, ['c1'])).toBe(false)
  })

  it('names the bid the copy was made from', () => {
    expect(sealedCopySourceRef('482')).toBe('b482')
    expect(sealedCopySourceRef('b482')).toBe('b482')
    expect(sealedCopySourceRef(482)).toBe('b482')
    expect(sealedCopySourceRef(null)).toBe('')
    expect(sealedCopyWords('b482').map(plainSentence)).toEqual([
      'This is the robot’s copy of b482.',
      'Its counts, its prices and its notes stay closed so the robot’s number does not sway yours.',
      'They open when b482 is sent, or when a best effort is recorded on its Cover Letter.',
    ])
  })

  it('still says what opens it when the page does not hold that bid', () => {
    expect(sealedCopyWords('').map(plainSentence)).toEqual([
      'This is a robot’s copy of a bid that is not sent yet.',
      'Its counts, its prices and its notes stay closed so the robot’s number does not sway yours.',
      'They open when that bid is sent, or when a best effort is recorded on its Cover Letter.',
    ])
  })

  it('every sentence is plain', () => {
    for (const s of [SEALED_COPY_TITLE, ...sealedCopyWords('b482'), ...sealedCopyWords('')]) {
      expect({ s, fails: plainWordsFailures(plainSentence(s)) }).toEqual({ s, fails: [] })
    }
  })

  it('shows on the tabs the seal empties, and on no other', () => {
    expect([...SEALED_COPY_TABS].sort()).toEqual(['counts', 'cover-letter', 'labor', 'pricing', 'submission-followup', 'takeoffs'])
    expect(SEALED_COPY_TABS.has('rfi')).toBe(false)
  })
})
