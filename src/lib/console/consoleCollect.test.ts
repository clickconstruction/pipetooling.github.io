import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS } from './consoleChain'
import { sideKey } from './consoleLoad'
import { COLLECT_READERS, COLLECT_STEPS, bankRead, collectSides, releasesRead, returnedRead } from './consoleCollect'
import { READ_FAILED_WORDS } from './onceRead'

const words = (text: string | null | undefined): string => (text == null ? '' : plainSentence(text))

describe('the Collect band’s readers', () => {
  it('answers readers the chain names, each on the people’s side of its own step', () => {
    const steps = CONSOLE_CHAIN.flatMap((band) => band.steps)
    for (const reader of COLLECT_READERS) {
      expect(CONSOLE_READERS).toContain(reader)
      const step = steps.find((s) => s.key === COLLECT_STEPS[reader])
      expect(step?.people.kind === 'line' ? step.people.reader : null).toBe(reader)
    }
  })
})

describe('releasesRead', () => {
  it('counts the releases owed and says how many jobs they are on', () => {
    const read = releasesRead({ count: 3, jobIds: ['a', 'b', 'a'] })
    expect(read.count).toBe(3)
    expect(words(read.more)).toBe('On 2 jobs.')
    expect(words(releasesRead({ count: 1, jobIds: ['a'] }).more)).toBe('On 1 job.')
  })

  it('reads none owed as an empty line', () => {
    expect(releasesRead({ count: 0, jobIds: [] })).toEqual({ count: 0 })
  })
})

describe('bankRead', () => {
  it('counts the bank payments with money still to set against a bill', () => {
    expect(bankRead(7)).toEqual({ count: 7 })
    expect(bankRead(0)).toEqual({ count: 0 })
  })
})

describe('returnedRead', () => {
  it('counts the open cases and names the day the oldest was opened, by the company’s calendar', () => {
    // 03:30 UTC on the 2nd is still the evening of the 1st where the company works.
    const read = returnedRead([{ opened_at: '2026-12-03T16:00:00Z' }, { opened_at: '2026-12-02T03:30:00Z' }, { opened_at: null }])
    expect(read.count).toBe(3)
    expect(read.oldestYmd).toBe('2026-12-01')
  })

  it('reads no open case as an empty line', () => {
    expect(returnedRead([])).toEqual({ count: 0 })
  })
})

describe('collectSides', () => {
  it('draws nothing for a read still on its way, and says a failed one could not be read', () => {
    const reading = { status: 'reading' } as const
    expect(collectSides({ bank: reading, returned: reading, releases: reading }).reads.size).toBe(0)
    const sides = collectSides({ bank: { status: 'ok', value: 7 }, returned: { status: 'failed' }, releases: { status: 'failed' } })
    expect(sides.closed.get('collect.returned')).toBe(READ_FAILED_WORDS)
    expect(sides.closed.get('collect.release')).toBe(READ_FAILED_WORDS)
    expect(sides.reads.get(sideKey('collect.bank', 'people'))).toEqual({ count: 7 })
    expect(collectSides({ bank: { status: 'failed' }, returned: reading, releases: { status: 'ok', value: { count: 2, jobIds: ['a'] } } }).reads.get(sideKey('collect.release', 'people'))?.count).toBe(2)
  })
})
