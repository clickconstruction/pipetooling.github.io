/**
 * A stage as a message names it, and Go's words on a stage whose first day has passed (findings 590 and 591).
 * Made-up stages.
 */
import { describe, expect, it } from 'vitest'
import { stagesThatReadAlike } from './scheduleCardHead'
import { askText, goWords, holdText, type Stage } from './startChecks'
import { firstDayPassed, goWordsOn, stageForMessage } from './messageStage'

const stage = (id: string, over: Partial<Stage> = {}): Stage => ({
  id,
  part: 'Lodge',
  job: 'J2101',
  name: 'Top Out',
  window: ['2026-11-20', '2026-11-24'],
  trip: null,
  finished: false,
  theirDays: [],
  bullets: [{ id: `${id}-b1`, on: 'them', words: 'Power is on for our tools.', wantsPhoto: false, eye: false, yes: null, asks: [], byDay: null }],
  decision: null,
  arrivals: [],
  ...over,
})
const SITE = { noticeDays: 2, contact: 'Dana' }

describe('stageForMessage (finding 590)', () => {
  const a = stage('a')
  const b = stage('b', { job: 'J2103' })
  const c = stage('c', { name: 'Rough In' })
  const alike = stagesThatReadAlike([a, b, c])

  it('names the job where another card shares the part and the stage, and nowhere else', () => {
    expect(stageForMessage(a, alike).part).toBe('Lodge J2101')
    expect(stageForMessage(b, alike).part).toBe('Lodge J2103')
    expect(stageForMessage(c, alike)).toBe(c)
    expect(stageForMessage(a, undefined)).toBe(a)
  })

  it('the ask then says which Top Out it means', () => {
    const text = askText(SITE, [stageForMessage(a, alike)])
    expect(text).toContain('Lodge J2101 top out, we plan Fri Nov 20')
    // Unnamed, the two jobs' asks read alike.
    expect(askText(SITE, [a]).split('\n')[2]).toBe(askText(SITE, [{ ...b, bullets: a.bullets }]).split('\n')[2])
  })

  it('the hold note names it the same way', () => {
    expect(holdText(SITE, stageForMessage(b, alike), '2026-12-01')).toContain('holding our start on the Lodge J2103 top out.')
  })

  it('a site that is one part names the job alone, and a job with no label adds nothing', () => {
    const one = stage('x', { part: '' })
    const two = stage('y', { part: '', job: 'J2103' })
    const both = stagesThatReadAlike([one, two])
    expect(stageForMessage(one, both).part).toBe('J2101')
    const bare = stage('z', { job: ' ' })
    expect(stageForMessage(bare, new Set(['z']))).toBe(bare)
  })
})

describe('goWordsOn (finding 591)', () => {
  const s = stage('a')

  it('reads as goWords while our first day is ahead, and on the day itself', () => {
    expect(goWordsOn(s, '2026-11-18')).toBe(goWords(s))
    expect(goWordsOn(s, '2026-11-20')).toBe(goWords(s))
    expect(firstDayPassed(s, '2026-11-20')).toBe(false)
  })

  it('says the day has passed once it has, with no crew sent for it and no last check the day before', () => {
    const words = goWordsOn(s, '2026-11-29')
    expect(firstDayPassed(s, '2026-11-29')).toBe(true)
    expect(words).toBe('Our first day was Fri Nov 20. That day has passed. A Go now is a record for that day. Hold moves our start to a new day.')
    expect(words).not.toMatch(/Send the crew|comes back to you/)
  })

  it('a stage with no days planned has none to pass', () => {
    const none = stage('n', { window: null })
    expect(firstDayPassed(none, '2026-11-29')).toBe(false)
    expect(goWordsOn(none, '2026-11-29')).toBe(goWords(none))
  })
})
