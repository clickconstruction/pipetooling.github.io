import { describe, expect, it } from 'vitest'
import { buildStageFlow, type StageFlow, type StageFlowInput } from '../bridge/stageFlow'
import { buildFlowStrip } from '../bridge/flowStrip'
import { todayPace } from '../bridge/dial'
import type { OverviewCounts, OverviewDoors } from '../prospects/funnelOverview'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS, SIDE_ROADS_JOIN } from './consoleChain'
import { FUNNEL_CLOSED_WORDS, FUNNEL_READERS, PART_FAILED_WORDS, funnelSides } from './consoleFunnels'
import { sideKey } from './consoleLoad'
import { allFolded, consoleView, parseFolded, readHereWords, toggleFolded } from './consoleView'

/** Every count here is made up. */
const NOW = Date.parse('2026-12-04T15:00:00Z')
const ALL_DOORS: OverviewDoors = { deck: true, permits: true, hiring: true, hiringWhole: true, roll: true, report: false }
const COUNTS: OverviewCounts = {
  permits: { onFile: 480, waiting: 46, oldestWaitingYmd: '2026-11-24', skimmed: 434, investigating: 40, pursuing: 3 },
  deck: { toCall: 18, answeredBefore: 6, landed: 3, lastCallIso: null, onMessages: 2 },
  subs: { listed: 20, ranked: 11, called: 15, answered: 3, landed: 2, bench: 9, lastCallIso: null, onMessages: 1 },
  week: { calls: 0, answered: 0, landed: 0 },
  roll: { licensed: 700, journeymen: 300 },
  hiring: { screen: 6, interview: 2, tryout: 1, hired: 1, byRole: [], lastAddedIso: null },
}
const EMPTY: OverviewCounts = { permits: null, deck: null, subs: null, week: null, roll: null, hiring: null }
const WIRED = new Set<string>(FUNNEL_READERS)

const people = (view: ReturnType<typeof consoleView>, key: string) => view.bands.flatMap((b) => b.steps).find((s) => s.key === key)!.people
const robots = (view: ReturnType<typeof consoleView>, key: string) => view.bands.flatMap((b) => b.steps).find((s) => s.key === key)!.robots

describe('the three funnel bands, read through the Overview’s counts', () => {
  const sides = funnelSides(COUNTS, ALL_DOORS, NOW)

  it('answers only readers the chain names, each on a people’s line', () => {
    for (const reader of FUNNEL_READERS) expect(CONSOLE_READERS).toContain(reader)
    const lines = CONSOLE_CHAIN.flatMap((b) => b.steps).filter((s) => s.people.kind === 'line' && s.people.reader != null && WIRED.has(s.people.reader))
    expect(lines.map((s) => s.key).sort()).toEqual([...sides.reads.keys()].map((k) => k.replace(':people', '')).sort())
  })

  it('counts what waits at a step, where the Overview counts what came through it', () => {
    expect(sides.reads.get(sideKey('prospects.identify', 'people'))).toEqual({ count: 46, oldestYmd: '2026-11-24' })
    expect(sides.reads.get(sideKey('prospects.decide', 'people'))?.count).toBe(40)
    expect(sides.reads.get(sideKey('prospects.contact', 'people'))?.count).toBe(18)
    expect(sides.reads.get(sideKey('hires.decide', 'people'))).toEqual({ count: 6 })
    expect(sides.reads.get(sideKey('hires.contact', 'people'))?.count).toBe(3)
    // Twenty listed and eleven ranked leave nine to rank. Fifteen called leave five never called.
    expect(sides.reads.get(sideKey('subs.decide', 'people'))).toEqual({ count: 9 })
    expect(sides.reads.get(sideKey('subs.contact', 'people'))?.count).toBe(5)
  })

  it('says one more line under a count, and none where there is nothing to say', () => {
    const more = (key: string) => plainSentence(sides.reads.get(sideKey(key, 'people'))?.more ?? '')
    expect(more('prospects.decide')).toBe('3 marked Pursue.')
    expect(more('prospects.contact')).toBe('6 answered before. 2 wait on us in Messages.')
    expect(more('hires.contact')).toBe('2 in Interview. 1 on a Try-out.')
    expect(more('subs.contact')).toBe('3 answered. 1 waits on us in Messages.')
    const quiet = funnelSides({ ...COUNTS, deck: { toCall: 4, answeredBefore: 0, landed: 0, lastCallIso: null, onMessages: null } }, ALL_DOORS, NOW)
    expect(quiet.reads.get(sideKey('prospects.contact', 'people'))?.more).toBeNull()
  })

  it('writes the ratio as the Overview writes it, from the Overview’s own step counts', () => {
    // 480 on file to 40 kept, 40 to 18 on the deck, 18 to 3 landed.
    expect(sides.ratios.get('prospects.identify')).toBe('12:1')
    expect(sides.ratios.get('prospects.decide')).toBe('2.2:1')
    expect(sides.ratios.get('prospects.contact')).toBe('6:1')
    expect(sides.ratios.has('prospects.ours')).toBe(false)
    expect(sides.ratios.get('hires.identify')).toBe('117:1')
    expect(sides.ratios.get('subs.identify')).toBe('1.8:1')
  })

  it('draws a step behind a closed door as words, with no count', () => {
    const noSwitch = funnelSides(COUNTS, { ...ALL_DOORS, hiring: false, hiringWhole: false, roll: false }, NOW)
    for (const step of ['identify', 'decide', 'contact', 'ours']) expect(noSwitch.closed.get(`hires.${step}`)).toBe(FUNNEL_CLOSED_WORDS.hires)
    expect(noSwitch.reads.has(sideKey('hires.decide', 'people'))).toBe(false)
    expect(noSwitch.closed.has('prospects.identify')).toBe(false)
    const noPermits = funnelSides(COUNTS, { ...ALL_DOORS, permits: false }, NOW)
    expect(noPermits.closed.get('prospects.identify')).toBe('The office and the estimators skim the permits.')
    expect(noPermits.reads.has(sideKey('prospects.identify', 'people'))).toBe(false)
    expect(noPermits.reads.get(sideKey('prospects.contact', 'people'))?.count).toBe(18)
  })

  it('reads nothing before a part answers, and says so when a part failed', () => {
    expect(funnelSides(EMPTY, ALL_DOORS, NOW).reads.size).toBe(0)
    expect(funnelSides(EMPTY, ALL_DOORS, NOW).closed.size).toBe(0)
    const failed = funnelSides(EMPTY, ALL_DOORS, NOW, new Set(['permits']))
    expect(failed.closed.get('prospects.identify')).toBe(PART_FAILED_WORDS)
    expect(failed.closed.get('prospects.decide')).toBe(PART_FAILED_WORDS)
    expect(failed.closed.has('prospects.contact')).toBe(false)
  })
})

describe('the page as it is drawn', () => {
  const sides = funnelSides(COUNTS, ALL_DOORS, NOW)
  const view = consoleView({ reads: sides.reads, wired: WIRED, ratios: sides.ratios, closed: sides.closed })

  it('draws the chain’s eight bands in order, with the Bridge’s words on its five', () => {
    expect(view.bands.map((b) => b.name)).toEqual(['Prospects', 'Market', 'Sales', 'Hires', 'Subs', 'Build', 'Bill', 'Collect'])
    expect(view.bands.map((b) => b.steps.length).reduce((a, b) => a + b, 0)).toBe(48)
    expect(view.bands.find((b) => b.key === 'market')!.say).toBe('Demand.')
    expect(view.bands.find((b) => b.key === 'collect')!.say).toBe('The work billed.')
    expect(view.bands.find((b) => b.key === 'prospects')!.source).toContain('building permits')
    expect(view.bands.find((b) => b.key === 'market')!.source).toBeNull()
  })

  it('puts the join line under the last side road only', () => {
    expect(view.bands.filter((b) => b.join != null).map((b) => b.key)).toEqual(['subs'])
    expect(view.bands.find((b) => b.key === 'subs')!.join).toBe(SIDE_ROADS_JOIN)
  })

  it('draws a read line with its count, its ratio and its press', () => {
    expect(people(view, 'prospects.identify')).toMatchObject({ kind: 'line', count: 46, unit: 'permits to skim', share: 1, oldestYmd: '2026-11-24', door: { label: 'Skim permits' } })
    expect(view.bands[0]!.steps[0]!.ratio).toBe('12:1')
    expect(view.bands[0]!.totals).toEqual({ robots: 0, people: 104 })
    expect(view.bands[0]!.totalWords.people).toBe('104 waiting')
  })

  it('says a line it does not read yet is not read here, and keeps its press', () => {
    expect(people(view, 'build.hours')).toEqual({ kind: 'not_wired', words: 'Not read here yet', door: { label: 'Open Hours', to: '/people?tab=hours&approvals=1' } })
    expect(robots(view, 'market.plans')).toEqual({ kind: 'not_wired', words: 'Not read yet', door: null })
    expect(people(view, 'prospects.ours')).toMatchObject({ kind: 'no_count', words: 'No count yet' })
    expect(robots(view, 'prospects.contact')).toEqual({ kind: 'none', words: 'Nothing here for a robot' })
  })

  it('sums the tiles from the lines it read, and counts the ones it did not', () => {
    expect(view.tiles.people).toMatchObject({ waiting: 127, steps: 7, oldestYmd: '2026-11-24' })
    expect(view.tiles.robots.inLine).toBe(0)
    expect(view.tiles.unread).toBe(0)
    expect(view.lines.read).toBe(7)
    expect(view.lines.all).toBe(view.lines.read + view.tiles.notWired + view.tiles.noCount)
    expect(plainSentence(readHereWords(view.lines) ?? '')).toBe(`7 of the chain’s ${view.lines.all} lines are read here so far. Each of the rest names the page that counts it.`)
    expect(readHereWords({ all: 57, read: 57 })).toBeNull()
  })

  it('draws a closed step as words alone, and a line still being read as reading', () => {
    const noSwitch = funnelSides(COUNTS, { ...ALL_DOORS, hiring: false, hiringWhole: false, roll: false }, NOW)
    const shut = consoleView({ reads: noSwitch.reads, wired: WIRED, ratios: noSwitch.ratios, closed: noSwitch.closed })
    expect(people(shut, 'hires.decide')).toEqual({ kind: 'closed', words: FUNNEL_CLOSED_WORDS.hires })
    expect(people(shut, 'hires.ours')).toEqual({ kind: 'closed', words: FUNNEL_CLOSED_WORDS.hires })
    const early = consoleView({ reads: new Map(), wired: WIRED })
    expect(people(early, 'prospects.identify')).toMatchObject({ kind: 'unread', words: 'Reading…' })
    expect(early.tiles.unread).toBe(7)
  })
})

describe('the weekly pace on the Console', () => {
  const pile = { pileUsd: 45_000, pileCount: 4, inPerWeekUsd: 23_000, outPerWeekUsd: 11_000 }
  const offers = { sentUsd: 100_000, wonUsd: 50_000, lostUsd: 20_000 }
  const input: StageFlowInput = {
    market: { bidsInvited: 5, bidsInvitedUsd: 250_000, estimatesRequested: 0, estimatesRequestedUsd: 0, weeks: 5,
      worth: { perWeekUsd: 22_340, bidsPerWeekUsd: 22_340, estimatesPerWeekUsd: 0 } },
    sales: { bids: offers, estimates: offers, awaiting: { bids: 2, bidsUsd: 12_000, estimates: 1, estimatesUsd: 900 }, soldPerWeekUsd: 10_000 },
    build: { ...pile, knownJobs: 4, guessUsd: 0, guessJobs: 0 },
    bill: { ...pile, outPerWeekUsd: 10_000 },
    collect: { ...pile, outPerWeekUsd: 15_250, lateCount: 1 },
    fieldPerWeekUsd: 11_000, heldLinkId: null,
  }
  const draw = (value: StageFlow) => consoleView({ reads: new Map(), flow: { status: 'ok', value } })

  it('matches all five Bridge amounts and lights only its chosen band even in a tie', () => {
    const flow = buildStageFlow(input)
    const strip = buildFlowStrip(flow, Object.fromEntries(flow.stages.map(s => [s.id, todayPace(input, s.id)])), { marketIsWorth: true })
    const view = draw(flow)
    expect(flow.linkId).toBe('sales')
    expect(flow.pairId).toBe('bill')
    expect(view.bands.filter(b => b.lit).map(b => b.key)).toEqual([strip.litId])
    expect(view.bands.filter(b => b.weekly).map(b => b.key)).toEqual(strip.sections.map(s => s.id))
    for (const section of strip.sections) {
      const weekly = view.bands.find(b => b.key === section.id)!.weekly
      expect(section.label).toContain(weekly)
    }
    expect(view.stuck).toEqual({ title: 'Sales', detail: '$10k sold a week' })
    expect(view.bands.find(b => b.lit)?.say).toBe('Leads. The narrowest step.')
  })

  it('honours the held link even when another stage has a lower number', () => {
    const flow = buildStageFlow({ ...input, heldLinkId: 'build' })
    expect(flow.heldStands).toBe(true)
    expect(draw(flow).stuck).toEqual({ title: 'Build', detail: '$11k built a week' })
    expect(draw(flow).bands.filter(b => b.lit).map(b => b.key)).toEqual(['build'])
  })

  it('never substitutes asks, a zero or a different link for a missing reading', () => {
    const flow = buildStageFlow({ ...input, market: { ...input.market!, worth: null }, bill: null })
    const partial = draw(flow)
    expect(partial.bands.find(b => b.key === 'market')?.weekly).toBe('Weekly pace unavailable')
    expect(partial.bands.find(b => b.key === 'bill')?.weekly).toBe('Weekly pace unavailable')
    expect(partial.stuck.title).toBe('Sales')
    const empty = draw({ ...flow, stages: [], linkId: null })
    expect(empty.bands.filter(b => b.lit)).toHaveLength(0)
    expect(empty.stuck).toEqual({ title: 'No narrowest step yet', detail: null })
    const zero = draw({ ...flow, stages: flow.stages.map(s => s.id === 'collect' ? { ...s, paceUsd: 0 } : s) })
    expect(zero.bands.find(b => b.key === 'collect')?.weekly).toBe('$0 paid a week')
  })
})

describe('the bands a reader folded', () => {
  it('opens with every band open, whatever the device kept', () => {
    expect(parseFolded(null)).toEqual([])
    expect(parseFolded('not json')).toEqual([])
    expect(parseFolded('{"a":1}')).toEqual([])
    expect(parseFolded('["sales","nowhere","prospects"]')).toEqual(['prospects', 'sales'])
  })

  it('folds and opens one band, in the chain’s order, and all of them', () => {
    expect(toggleFolded([], 'build')).toEqual(['build'])
    expect(toggleFolded(['build'], 'prospects')).toEqual(['prospects', 'build'])
    expect(toggleFolded(['prospects', 'build'], 'build')).toEqual(['prospects'])
    expect(allFolded()).toEqual(['prospects', 'market', 'sales', 'hires', 'subs', 'build', 'bill', 'collect'])
  })
})
