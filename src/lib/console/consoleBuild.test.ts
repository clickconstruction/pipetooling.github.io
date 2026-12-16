import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS } from './consoleChain'
import { sideKey } from './consoleLoad'
import { BUILD_READERS, BUILD_STEPS, buildSides, hoursRead, submittalsRead } from './consoleBuild'
import { READ_FAILED_WORDS } from './onceRead'

const words = (text: string | null | undefined): string => (text == null ? '' : plainSentence(text))

describe('the Build band’s readers', () => {
  it('answers readers the chain names, each on the people’s side of its own step', () => {
    const steps = CONSOLE_CHAIN.flatMap((band) => band.steps)
    for (const reader of BUILD_READERS) {
      expect(CONSOLE_READERS).toContain(reader)
      const step = steps.find((s) => s.key === BUILD_STEPS[reader])
      expect(step?.people.kind === 'line' ? step.people.reader : null).toBe(reader)
    }
  })
})

describe('hoursRead', () => {
  it('counts the sessions that wait, with the oldest day worked and the people they are from', () => {
    const read = hoursRead({ sessions: 12, people: 4, oldestWorkDate: '2026-11-27' })
    expect(read.count).toBe(12)
    expect(read.oldestYmd).toBe('2026-11-27')
    expect(words(read.more)).toBe('From 4 people.')
    expect(words(hoursRead({ sessions: 1, people: 1, oldestWorkDate: '2026-12-03' }).more)).toBe('From 1 person.')
  })

  it('reads none waiting as an empty line', () => {
    expect(hoursRead(null)).toEqual({ count: 0 })
  })
})

describe('submittalsRead', () => {
  it('counts the shared submittals nobody has opened, with how long ago the oldest was shared', () => {
    const read = submittalsRead({ unopened: { count: 2, first: { days: 9 } } })
    expect(read.count).toBe(2)
    expect(words(read.more)).toBe('The oldest was shared 9 days ago and nobody has opened it.')
    expect(words(submittalsRead({ unopened: { count: 1, first: { days: 1 } } }).more)).toBe('The oldest was shared 1 day ago and nobody has opened it.')
  })

  it('reads none unopened as an empty line', () => {
    expect(submittalsRead({ unopened: { count: 0, first: null } })).toEqual({ count: 0 })
  })
})

describe('buildSides', () => {
  it('draws nothing for a read still on its way, and says a failed one could not be read', () => {
    const reading = { status: 'reading' } as const
    const none = { status: 'ok', value: { unopened: { count: 0, first: null } } } as const
    expect(buildSides({ hours: reading, submittals: reading }).reads.size).toBe(0)
    expect(buildSides({ hours: { status: 'failed' }, submittals: none }).closed.get('build.hours')).toBe(READ_FAILED_WORDS)
    expect(buildSides({ hours: { status: 'ok', value: null }, submittals: reading }).reads.get(sideKey('build.hours', 'people'))).toEqual({ count: 0 })
  })

  it('keeps each line to its own read: a failed submittals read leaves the time cards standing', () => {
    const sides = buildSides({ hours: { status: 'ok', value: { sessions: 3, people: 2, oldestWorkDate: '2026-12-01' } }, submittals: { status: 'failed' } })
    expect(sides.closed.get('build.submittals')).toBe(READ_FAILED_WORDS)
    expect(sides.reads.get(sideKey('build.hours', 'people'))?.count).toBe(3)
    expect(sides.reads.has(sideKey('build.submittals', 'people'))).toBe(false)
  })
})
