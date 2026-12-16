import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import type { ConsoleBand } from './consoleChain'
import { bandTotalWords, bandTotals, consoleTiles, countSaid, countedWords, daysWaited, fullestLines, handOffWords, oldestWords, peopleTileWords, robotsTileWords, sideKey, sideLoad, type ConsoleReads, type SideRead } from './consoleLoad'

const TODAY = '2026-12-02'
const door = { label: 'Skim permits', to: '/prospects?tab=permits' }

/** A chain small enough to read: one of each kind of side. */
const CHAIN: ConsoleBand[] = [
  {
    key: 'prospects',
    name: 'Prospects',
    kind: 'before',
    stage: null,
    steps: [
      { key: 'p.identify', name: 'Identify', robots: { kind: 'note', words: 'Reads five cities each morning.', reader: 'permit_pulls' }, people: { kind: 'line', unit: ['permit to skim', 'permits to skim'], reader: 'permits_waiting', door } },
      { key: 'p.contact', name: 'Contact', robots: { kind: 'none' }, people: { kind: 'line', unit: ['builder to call', 'builders to call'], reader: 'deck_to_call', door: null } },
      { key: 'p.ours', name: 'Ours', robots: { kind: 'none' }, people: { kind: 'line', unit: ['builder to make a customer', 'builders to make customers'], reader: null, door: null } },
    ],
  },
  {
    key: 'market',
    name: 'Market',
    kind: 'bridge',
    stage: 'market',
    steps: [
      { key: 'm.price', name: 'Price', robots: { kind: 'line', unit: ['price sheet to build', 'price sheets to build'], reader: 'price_sheets', door: null }, people: { kind: 'line', unit: ['price request to chase', 'price requests to chase'], reader: 'price_requests', door: null } },
      { key: 'm.work', name: 'Do the work', robots: { kind: 'none' }, people: { kind: 'fact', words: 'The crews out today.' } },
    ],
  },
]

const reads = (entries: Record<string, SideRead>): ConsoleReads => new Map(Object.entries(entries))
const ALL = reads({
  [sideKey('p.identify', 'robots')]: { count: 0, state: 'on_time' },
  [sideKey('p.identify', 'people')]: { count: 46, oldestYmd: '2026-11-24' },
  [sideKey('p.contact', 'people')]: { count: 0 },
  [sideKey('m.price', 'robots')]: { count: 7, state: 'waiting_on_person', handOff: 2, oldestYmd: '2026-11-30', more: ' 2 wait on a supply house’s quote. ' },
  [sideKey('m.price', 'people')]: { count: 23, oldestYmd: '2026-11-20' },
})

describe('a side, as it is drawn', () => {
  const fullest = fullestLines(CHAIN, ALL)

  it('cuts every bar to the fullest line on its own side', () => {
    expect(fullest).toEqual({ robots: 7, people: 46 })
    expect(fullestLines(CHAIN, reads({}))).toEqual({ robots: 1, people: 1 })
  })

  it('draws a line with its count, its words fitted to the count, its bar and its door', () => {
    expect(sideLoad(CHAIN[0]!.steps[0]!, 'people', ALL, fullest)).toEqual({ kind: 'line', count: 46, unit: 'permits to skim', share: 1, oldestYmd: '2026-11-24', state: null, handOff: 0, more: null, door })
    expect(sideLoad(CHAIN[1]!.steps[0]!, 'people', ALL, fullest)).toMatchObject({ kind: 'line', count: 23, share: 0.5 })
    expect(sideLoad(CHAIN[1]!.steps[0]!, 'robots', ALL, fullest)).toEqual({ kind: 'line', count: 7, unit: 'price sheets to build', share: 1, oldestYmd: '2026-11-30', state: 'waiting_on_person', handOff: 2, more: '2 wait on a supply house’s quote.', door: null })
    const one = reads({ [sideKey('m.price', 'robots')]: { count: 1, handOff: 5 } })
    expect(sideLoad(CHAIN[1]!.steps[0]!, 'robots', one, fullestLines(CHAIN, one))).toMatchObject({ unit: 'price sheet to build', handOff: 1 })
  })

  it('tells the five kinds of nothing apart', () => {
    expect(sideLoad(CHAIN[0]!.steps[1]!, 'robots', ALL, fullest)).toEqual({ kind: 'none', words: 'Nothing here for a robot' })
    expect(sideLoad(CHAIN[0]!.steps[0]!, 'robots', ALL, fullest)).toEqual({ kind: 'note', words: 'Reads five cities each morning.', state: 'on_time' })
    expect(sideLoad(CHAIN[1]!.steps[1]!, 'people', ALL, fullest)).toEqual({ kind: 'fact', words: 'The crews out today.', state: null })
    expect(sideLoad(CHAIN[0]!.steps[2]!, 'people', ALL, fullest)).toEqual({ kind: 'no_count', words: 'No count yet', door: null })
    expect(sideLoad(CHAIN[0]!.steps[1]!, 'people', ALL, fullest)).toEqual({ kind: 'clear', words: 'Nothing waiting.', state: null, door: null })
    expect(sideLoad(CHAIN[0]!.steps[0]!, 'people', reads({}), fullest)).toEqual({ kind: 'unread', words: 'Reading…', door })
  })
})

describe('a band’s totals and the three tiles', () => {
  it('adds each side’s lines, and a folded band keeps the two numbers', () => {
    expect(bandTotals(CHAIN[0]!, ALL)).toEqual({ robots: 0, people: 46 })
    expect(bandTotals(CHAIN[1]!, ALL)).toEqual({ robots: 7, people: 23 })
    expect(bandTotalWords({ robots: 7, people: 23 })).toEqual({ robots: '7 in line', people: '23 waiting' })
  })

  it('groups the thousands of a total, as the tiles and a step’s own count do (finding 885)', () => {
    expect(bandTotalWords({ robots: 1000, people: 1204 })).toEqual({ robots: '1,000 in line', people: '1,204 waiting' })
    expect(bandTotalWords({ robots: 999, people: 0 })).toEqual({ robots: '999 in line', people: '0 waiting' })
    expect(countSaid(12045)).toBe('12,045')
  })

  it('sums the chain, counts the steps with someone waiting, and keeps the oldest day of each side', () => {
    const tiles = consoleTiles(CHAIN, ALL)
    expect(tiles).toEqual({ robots: { inLine: 7, running: 0, stopped: 0, oldestYmd: '2026-11-30', noDay: 0 }, people: { waiting: 69, steps: 2, oldestYmd: '2026-11-20', noDay: 0 }, noCount: 1, unread: 0, notWired: 0 })
    expect(plainSentence(robotsTileWords(tiles.robots, TODAY))).toBe('0 running · 0 stopped. The oldest has waited 2 days.')
    expect(plainSentence(peopleTileWords(tiles.people, TODAY))).toBe('Across 2 steps. The oldest has waited 12 days.')
  })

  it('says the oldest is among the lines that say how long when a counted line states no day (finding 887)', () => {
    // Builders to call has 5 on it and states no day, so an older wait can stand there.
    const some = reads({ [sideKey('p.identify', 'people')]: { count: 46, oldestYmd: '2026-11-24' }, [sideKey('p.contact', 'people')]: { count: 5 }, [sideKey('m.price', 'people')]: { count: 23, oldestYmd: '2026-11-20' } })
    const tiles = consoleTiles(CHAIN, some)
    expect(tiles.people).toEqual({ waiting: 74, steps: 3, oldestYmd: '2026-11-20', noDay: 1 })
    expect(plainSentence(peopleTileWords(tiles.people, TODAY))).toBe('Across 3 steps. Of the lines that say how long, the oldest has waited 12 days.')
    expect(plainSentence(peopleTileWords({ ...tiles.people, oldestYmd: TODAY }, TODAY))).toBe('Across 3 steps. Of the lines that say how long, the oldest came in today.')
    // A line with nothing on it holds no wait, so it changes nothing.
    const clear = consoleTiles(CHAIN, reads({ [sideKey('p.identify', 'people')]: { count: 46, oldestYmd: '2026-11-24' }, [sideKey('p.contact', 'people')]: { count: 0 } }))
    expect(clear.people.noDay).toBe(0)
    expect(plainSentence(peopleTileWords(clear.people, TODAY))).toBe('Across 1 step. The oldest has waited 8 days.')
    // The robots' tile keeps the same rule.
    const robots = consoleTiles(CHAIN, reads({ [sideKey('m.price', 'robots')]: { count: 3 } })).robots
    expect(robots.noDay).toBe(1)
    expect(plainSentence(robotsTileWords({ ...robots, oldestYmd: '2026-11-30' }, TODAY))).toBe('0 running · 0 stopped. Of the lines that say how long, the oldest has waited 2 days.')
    // With no day on any line the tile says nothing of the oldest, as before.
    expect(plainSentence(peopleTileWords(consoleTiles(CHAIN, reads({ [sideKey('p.contact', 'people')]: { count: 5 } })).people, TODAY))).toBe('Across 1 step.')
    // A step's own line is one line, and reads as it did.
    expect(plainSentence(oldestWords('2026-11-20', TODAY) ?? '')).toBe('The oldest has waited 12 days.')
  })

  it('counts a robot that is stopped with nothing in line, and the lines not read yet', () => {
    const tiles = consoleTiles(CHAIN, reads({ [sideKey('p.identify', 'robots')]: { count: 0, state: 'stopped' }, [sideKey('m.price', 'robots')]: { count: 3, state: 'running' } }))
    expect(tiles.robots).toEqual({ inLine: 3, running: 1, stopped: 1, oldestYmd: null, noDay: 1 })
    expect(tiles.unread).toBe(3)
    expect(plainSentence(robotsTileWords(tiles.robots, TODAY))).toBe('1 running · 1 stopped.')
    expect(plainSentence(peopleTileWords(tiles.people, TODAY))).toBe('Across 0 steps.')
  })

  it('sets apart a line the page does not read yet from one nobody counts and one still being read', () => {
    const wired = new Set(['permits_waiting'])
    const fullest = fullestLines(CHAIN, ALL)
    expect(sideLoad(CHAIN[0]!.steps[0]!, 'people', ALL, fullest, wired)).toMatchObject({ kind: 'line', count: 46 })
    expect(sideLoad(CHAIN[0]!.steps[1]!, 'people', ALL, fullest, wired)).toEqual({ kind: 'not_wired', words: 'Not read here yet', door: null })
    expect(sideLoad(CHAIN[1]!.steps[0]!, 'robots', ALL, fullest, wired)).toEqual({ kind: 'not_wired', words: 'Not read yet', door: null })
    expect(sideLoad(CHAIN[0]!.steps[2]!, 'people', ALL, fullest, wired)).toMatchObject({ kind: 'no_count' })
    // A robot's note is words whether its reader is wired or not.
    expect(sideLoad(CHAIN[0]!.steps[0]!, 'robots', ALL, fullest, wired)).toMatchObject({ kind: 'note' })
    const tiles = consoleTiles(CHAIN, ALL, wired)
    expect(tiles.people).toEqual({ waiting: 46, steps: 1, oldestYmd: '2026-11-24', noDay: 0 })
    expect(tiles.robots.inLine).toBe(0)
    expect(tiles).toMatchObject({ notWired: 3, noCount: 1, unread: 0 })
  })

  it('says how many of the chain’s lines are counted', () => {
    expect(plainSentence(countedWords(CHAIN))).toBe('4 of 5 lines counted')
  })
})

describe('the words for a wait and a hand-off', () => {
  it('counts whole days, never under zero', () => {
    expect(daysWaited('2026-11-24', TODAY)).toBe(8)
    expect(daysWaited('2026-11-24T15:00:00Z', TODAY)).toBe(8)
    expect(daysWaited('2026-12-05', TODAY)).toBe(0)
    expect(daysWaited(null, TODAY)).toBeNull()
    expect(daysWaited('not a day', TODAY)).toBeNull()
  })

  it('says the oldest wait, and nothing where the reader does not know', () => {
    expect(plainSentence(oldestWords('2026-12-01', TODAY) ?? '')).toBe('The oldest has waited 1 day.')
    expect(oldestWords('2026-12-02', TODAY)).toBe('The oldest came in today.')
    expect(oldestWords(null, TODAY)).toBeNull()
  })

  it('names a hand-off only where there is one', () => {
    expect(plainSentence(handOffWords(2) ?? '')).toBe('2 need a person')
    expect(plainSentence(handOffWords(1500) ?? '')).toBe('1,500 need a person')
    expect(plainSentence(handOffWords(1) ?? '')).toBe('1 needs a person')
    expect(handOffWords(0)).toBeNull()
  })
})
