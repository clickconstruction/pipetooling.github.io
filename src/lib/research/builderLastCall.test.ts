import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { callOutcomeWords, lastCallLine, type BuilderCalls } from './builderLastCall'

/** Whether we ever called a company, as its page says it (punch list #465, step 3's leftover). Every name is made up. */
const TODAY = '2026-12-07'
const none: BuilderCalls = { leads: 0, calls: 0, last: null }
const said = (calls: BuilderCalls, by: string | null = null) => plainSentence(lastCallLine(calls, TODAY, by))

describe('the line of Us and them that says whether we called', () => {
  it('says Never called for a company with no lead', () => {
    expect(said(none)).toBe('Never called.')
  })

  it('says a lead is waiting when one holds no call, so nobody makes a second', () => {
    expect(said({ leads: 1, calls: 0, last: null })).toBe('Never called. A lead is on Prospects with no call on it.')
    expect(said({ leads: 2, calls: 0, last: null })).toBe('Never called. 2 leads are on Prospects with no call on them.')
  })

  it('says the last call with its day, who made it and how it went', () => {
    const last = { interaction_type: 'answered', created_at: '2026-12-04T16:20:00Z', created_by: 'u1' }
    expect(said({ leads: 1, calls: 1, last }, 'Dana Whitlock')).toBe('Last called Dec 4 by Dana Whitlock: they answered.')
  })

  it('counts the calls when there is more than one', () => {
    const last = { interaction_type: 'didnt_answer', created_at: '2026-11-20T18:00:00Z', created_by: 'u2' }
    expect(said({ leads: 1, calls: 3, last })).toBe('Last called Nov 20: no answer. 3 calls logged.')
  })

  it('says the year of a call that is not this year’s', () => {
    const last = { interaction_type: 'answered', created_at: '2025-08-26T18:00:00Z', created_by: null }
    expect(said({ leads: 1, calls: 1, last })).toBe('Last called Aug 26, 2025: they answered.')
  })

  it('takes the day in the company’s time zone, not the instant’s first ten characters', () => {
    // 03:30 UTC on the 5th is still the evening of the 4th in the company's zone.
    const last = { interaction_type: 'answered', created_at: '2026-12-05T03:30:00Z', created_by: null }
    expect(said({ leads: 1, calls: 1, last })).toBe('Last called Dec 4: they answered.')
  })

  it('leaves the day out when the call holds none', () => {
    expect(said({ leads: 1, calls: 1, last: { interaction_type: 'answered', created_at: null, created_by: null } })).toBe('Last called: they answered.')
  })

  it('marks the day, the caller and the count as values', () => {
    const last = { interaction_type: 'answered', created_at: '2026-12-04T16:20:00Z', created_by: 'u1' }
    const line = lastCallLine({ leads: 1, calls: 2, last }, TODAY, 'Dana Whitlock')
    expect(line).toContain('⟪last|Dec 4⟫')
    expect(line).toContain('⟪by|Dana Whitlock⟫')
    expect(line).toContain('⟪calls|2⟫')
  })

  it('reads any call that was not answered as no answer', () => {
    expect(callOutcomeWords('answered')).toBe('they answered')
    expect(callOutcomeWords('didnt_answer')).toBe('no answer')
  })
})
