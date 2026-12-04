import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS } from './consoleChain'
import { sideKey } from './consoleLoad'
import { MARKET_READERS, MARKET_STEPS, auditsRead, marketSides, pricesRead } from './consoleMarket'
import { READ_FAILED_WORDS } from './onceRead'

const words = (text: string | null | undefined): string => (text == null ? '' : plainSentence(text))

describe('the Market band’s readers', () => {
  it('answers readers the chain names, each on the people’s side of its own step', () => {
    const steps = CONSOLE_CHAIN.flatMap((band) => band.steps)
    for (const reader of MARKET_READERS) {
      expect(CONSOLE_READERS).toContain(reader)
      const step = steps.find((s) => s.key === MARKET_STEPS[reader])
      expect(step?.people.kind).toBe('line')
      expect(step?.people.kind === 'line' ? step.people.reader : null).toBe(reader)
    }
  })
})

describe('pricesRead', () => {
  it('counts the late price requests and says how late the longest is', () => {
    const read = pricesRead({ count: 3, first: { daysLate: 5 } })
    expect(read.count).toBe(3)
    expect(words(read.more)).toBe('The longest is 5 days past the date asked for.')
    expect(words(pricesRead({ count: 1, first: { daysLate: 1 } }).more)).toBe('The longest is 1 day past the date asked for.')
  })

  it('reads none late as an empty line', () => {
    expect(pricesRead(null)).toEqual({ count: 0 })
  })
})

describe('auditsRead', () => {
  it('counts the robot bids a person can judge, with the robots’ open questions under them', () => {
    const read = auditsRead({ pending: 4, questions: 2 })
    expect(read.count).toBe(4)
    expect(words(read.more)).toBe('2 robot questions wait on an answer.')
    expect(words(auditsRead({ pending: 0, questions: 1 }).more)).toBe('1 robot question waits on an answer.')
  })

  it('says nothing more when no question is open', () => {
    expect(auditsRead({ pending: 2, questions: 0 })).toEqual({ count: 2, more: null })
  })
})

describe('marketSides', () => {
  it('draws nothing for a read still on its way', () => {
    const sides = marketSides({ prices: { status: 'reading' }, audits: { status: 'reading' } })
    expect(sides.reads.size).toBe(0)
    expect(sides.closed.size).toBe(0)
  })

  it('puts each answered read on its own step, and says a failed one could not be read', () => {
    const sides = marketSides({ prices: { status: 'failed' }, audits: { status: 'ok', value: { pending: 1, questions: 0 } } })
    expect(sides.closed.get('market.price')).toBe(READ_FAILED_WORDS)
    expect(sides.reads.has(sideKey('market.price', 'people'))).toBe(false)
    expect(sides.reads.get(sideKey('market.robot_bid', 'people'))?.count).toBe(1)
  })
})
