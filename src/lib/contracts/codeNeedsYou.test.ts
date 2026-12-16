import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { CODE_NEEDS_YOU_DAYS, CODE_NEEDS_YOU_PRESS, codeEndedAtMs, codeNeedsYouDetail, codeNeedsYouFigure, codeNeedsYouItem, codeNeedsYouLines, codeNeedsYouSum, codeNeedsYouTitle, type NeedsYouCode, type NeedsYouCodePaper } from './codeNeedsYou'

const NOW = Date.parse('2026-12-01T18:00:00.000Z')
const code = (over: Partial<NeedsYouCode> = {}): NeedsYouCode => ({ id: 'c1', ends_at: '2026-12-01T17:00:00.000Z', ended_at: '2026-12-01T16:30:00.000Z', site_address: '118 Old Quarry Trl, Sampleton, TX', ...over })
const paper = (over: Partial<NeedsYouCodePaper> = {}): NeedsYouCodePaper => ({ signing_code_id: 'c1', status: 'sent', signer_consented_at: null, ...over })

describe('when a code ended', () => {
  it('is the moment it was ended by hand, else its own time once that has passed', () => {
    expect(codeEndedAtMs(code(), NOW)).toBe(Date.parse('2026-12-01T16:30:00.000Z'))
    expect(codeEndedAtMs(code({ ended_at: null }), NOW)).toBe(Date.parse('2026-12-01T17:00:00.000Z'))
  })

  it('is not yet, for a code that still works', () => {
    expect(codeEndedAtMs(code({ ended_at: null, ends_at: '2026-12-01T19:00:00.000Z' }), NOW)).toBeNull()
    expect(codeEndedAtMs(code({ ended_at: null, ends_at: 'not a day' }), NOW)).toBeNull()
  })
})

describe('the lines for the codes one person showed', () => {
  it('counts a paper signed after the code ended, and one started and not signed', () => {
    const lines = codeNeedsYouLines([code()], [paper({ status: 'signed', signer_consented_at: '2026-12-01T16:31:00.000Z' }), paper(), paper({ status: 'signed', signer_consented_at: '2026-12-01T16:10:00.000Z' })], NOW)
    expect(lines).toEqual([{ codeId: 'c1', site: '118 Old Quarry Trl, Sampleton, TX', signedAfter: 1, waiting: 1, endedAtMs: Date.parse('2026-12-01T16:30:00.000Z') }])
  })

  it('has no line for a code where everyone signed while it showed, or nobody typed in', () => {
    expect(codeNeedsYouLines([code()], [paper({ status: 'signed', signer_consented_at: '2026-12-01T16:10:00.000Z' })], NOW)).toEqual([])
    expect(codeNeedsYouLines([code()], [], NOW)).toEqual([])
  })

  it('has no line for a code that still works: its window says what it needs to', () => {
    expect(codeNeedsYouLines([code({ ended_at: null, ends_at: '2026-12-01T19:00:00.000Z' })], [paper()], NOW)).toEqual([])
  })

  it('leaves three days after the code ended, by itself', () => {
    const day = 86_400_000
    expect(CODE_NEEDS_YOU_DAYS).toBe(3)
    const ended = Date.parse('2026-12-01T16:30:00.000Z')
    expect(codeNeedsYouLines([code()], [paper()], ended + 3 * day)).toHaveLength(1)
    expect(codeNeedsYouLines([code()], [paper()], ended + 3 * day + 1)).toEqual([])
  })

  it('reads only the papers off that code, and a paper taken back or of another kind counts for nothing', () => {
    const lines = codeNeedsYouLines([code()], [paper({ signing_code_id: 'other' }), paper({ signing_code_id: null }), paper({ status: 'unsent' }), paper({ status: 'signed', signer_consented_at: null })], NOW)
    expect(lines).toEqual([])
  })

  it('is one line a code, the newest ended first, and a code with no site says none', () => {
    const lines = codeNeedsYouLines([code(), code({ id: 'c2', ended_at: '2026-12-01T17:30:00.000Z', site_address: '  ' })], [paper(), paper({ signing_code_id: 'c2' })], NOW)
    expect(lines.map((l) => l.codeId)).toEqual(['c2', 'c1'])
    expect(lines[0]!.site).toBeNull()
  })
})

describe('several codes in the three days', () => {
  it('are added up into one line, which names the site only when one code has a line', () => {
    expect(codeNeedsYouSum([])).toBeNull()
    const one = codeNeedsYouLines([code()], [paper()], NOW)
    expect(codeNeedsYouSum(one)).toEqual({ signedAfter: 0, waiting: 1, site: '118 Old Quarry Trl, Sampleton, TX', codes: 1 })
    const two = codeNeedsYouLines([code(), code({ id: 'c2', site_address: '9 Mill Rd' })], [paper(), paper({ signing_code_id: 'c2' }), paper({ signing_code_id: 'c2', status: 'signed', signer_consented_at: '2026-12-01T17:00:00.000Z' })], NOW)
    expect(codeNeedsYouSum(two)).toEqual({ signedAfter: 1, waiting: 2, site: null, codes: 2 })
  })
})

describe('the number beside the line', () => {
  it('counts every person the line names: who signed after the code closed, and who started and has not signed', () => {
    expect(codeNeedsYouFigure({ signedAfter: 1, waiting: 1 })).toBe('2')
    expect(codeNeedsYouFigure({ signedAfter: 2, waiting: 3 })).toBe('5')
  })

  it('is one group’s count when the line names one group', () => {
    expect(codeNeedsYouFigure({ signedAfter: 2, waiting: 0 })).toBe('2')
    expect(codeNeedsYouFigure({ signedAfter: 0, waiting: 4 })).toBe('4')
  })

  it('is on the line Needs you prints, beside the words it counts', () => {
    expect(codeNeedsYouItem([])).toBeNull()
    const signed = paper({ status: 'signed', signer_consented_at: '2026-12-01T16:31:00.000Z' })
    // One person signed after the code ended and one more started and has not signed: the line names two people.
    expect(codeNeedsYouItem(codeNeedsYouLines([code()], [signed, paper()], NOW))).toEqual({
      title: '1 signed after you closed your signing code',
      detail: 'The code was for 118 Old Quarry Trl, Sampleton, TX. 1 more person started and has not signed. Each signed paper is on Agreements.',
      figure: '2',
    })
    expect(codeNeedsYouItem(codeNeedsYouLines([code()], [signed], NOW))!.figure).toBe('1')
    expect(codeNeedsYouItem(codeNeedsYouLines([code()], [paper(), paper(), paper()], NOW))!.figure).toBe('3')
  })

  it('adds up across several codes, as the words do', () => {
    const lines = codeNeedsYouLines([code(), code({ id: 'c2', site_address: '9 Mill Rd' })], [paper(), paper({ signing_code_id: 'c2' }), paper({ signing_code_id: 'c2', status: 'signed', signer_consented_at: '2026-12-01T17:00:00.000Z' })], NOW)
    expect(codeNeedsYouItem(lines)).toMatchObject({ title: '1 signed after you closed your signing code', figure: '3' })
  })
})

describe('the words', () => {
  it('lead with who signed after the code closed', () => {
    expect(codeNeedsYouTitle({ signedAfter: 2, waiting: 1 })).toBe('2 signed after you closed your signing code')
    expect(codeNeedsYouDetail({ site: '118 Old Quarry Trl', signedAfter: 2, waiting: 1 })).toBe('The code was for 118 Old Quarry Trl. 1 more person started and has not signed. Each signed paper is on Agreements.')
    expect(codeNeedsYouDetail({ site: null, signedAfter: 1, waiting: 3 })).toBe('3 more people started and have not signed. Each signed paper is on Agreements.')
    expect(codeNeedsYouDetail({ site: null, signedAfter: 1, waiting: 0 })).toBe('Each signed paper is on Agreements.')
  })

  it('say who has not signed when nobody signed after', () => {
    expect(codeNeedsYouTitle({ signedAfter: 0, waiting: 1 })).toBe('1 person has not signed off your signing code')
    expect(codeNeedsYouTitle({ signedAfter: 0, waiting: 4 })).toBe('4 people have not signed off your signing code')
    expect(codeNeedsYouDetail({ site: null, signedAfter: 0, waiting: 4 })).toBe('Each keeps a signing link of their own for 14 days.')
  })

  it('are plain', () => {
    const said = [codeNeedsYouTitle({ signedAfter: 2, waiting: 1 }), codeNeedsYouTitle({ signedAfter: 0, waiting: 1 }), codeNeedsYouTitle({ signedAfter: 0, waiting: 4 }), codeNeedsYouDetail({ site: null, signedAfter: 2, waiting: 1 }), codeNeedsYouDetail({ site: null, signedAfter: 0, waiting: 2 }), CODE_NEEDS_YOU_PRESS]
    for (const words of said) expect(plainWordsFailures(words), words).toEqual([])
  })
})
