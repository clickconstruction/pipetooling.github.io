import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS } from './consoleChain'
import { sideKey } from './consoleLoad'
import { BUILD_READERS, BUILD_STEPS, buildSides, hoursRead } from './consoleBuild'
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

describe('buildSides', () => {
  it('draws nothing for a read still on its way, and says a failed one could not be read', () => {
    expect(buildSides({ hours: { status: 'reading' } }).reads.size).toBe(0)
    expect(buildSides({ hours: { status: 'failed' } }).closed.get('build.hours')).toBe(READ_FAILED_WORDS)
    expect(buildSides({ hours: { status: 'ok', value: null } }).reads.get(sideKey('build.hours', 'people'))).toEqual({ count: 0 })
  })
})
