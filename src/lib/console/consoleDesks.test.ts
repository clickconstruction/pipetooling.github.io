import { describe, expect, it } from 'vitest'
import { buildCollectSheet, collectMoveFor } from '../bridge/collect/collectMoves'
import type { CollectPayer, CollectPayerCut } from '../bridge/collect/collectPayers'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS } from './consoleChain'
import { sideKey } from './consoleLoad'
import {
  DESK_READERS,
  DESK_STEPS,
  bidsPastRead,
  brokenRead,
  callsToMakeRead,
  collectSheetCounts,
  deskSides,
  estimatesRead,
  handMarkedRead,
  missedRead,
  noPriceRead,
  stalledRead,
  statementsRead,
  waitingRead,
  type BillDeskRead,
  type CollectDeskRead,
  type DesksInput,
  type SalesDeskRead,
} from './consoleDesks'
import { READ_FAILED_WORDS } from './onceRead'

const words = (text: string | null | undefined): string => (text == null ? '' : plainSentence(text))
const TODAY = '2026-12-08'

/** A payer as the move kernel reads one: made-up names, and only the fields a move is picked by. */
function payer(over: Partial<CollectPayer> & { payerName: string; usd: number }): CollectPayer {
  return {
    key: over.payerName,
    payerId: null,
    bills: [],
    billCount: 1,
    oldestAgeDays: 20,
    isGc: false,
    paceDays: null,
    promise: { state: 'none', promise: null, usd: 0 },
    byState: { collections: 0, promised: 0, broken: 0, doubtful: 0, late: over.usd, notdue: 0 },
    lastTouch: null,
    misses: 0,
    ...over,
  } as unknown as CollectPayer
}

const cutOf = (payers: CollectPayer[]): CollectPayerCut => ({ payers, cut: payers, cutUsd: 0, cutShare: 1, rest: { payers: 0, bills: 0, usd: 0, maxUsd: 0, oldestAgeDays: null, latePileUsd: 0 } }) as unknown as CollectPayerCut

const small = payer({ payerName: 'ZZ Small Payer', usd: 2_400 })
const big = payer({ payerName: 'ZZ Big Payer', usd: 48_000 })
const many = payer({ payerName: 'ZZ Many Bills', usd: 61_000, billCount: 9 })
const promised = payer({ payerName: 'ZZ Promised', usd: 12_000, promise: { state: 'promised', promise: { promisedYmd: '2026-12-20' } as never, usd: 12_000 }, byState: { collections: 0, promised: 12_000, broken: 0, doubtful: 0, late: 0, notdue: 0 } })
const collect: CollectDeskRead = { cut: cutOf([small, big, many, promised]), todayYmd: TODAY, brokenBills: 2 }

const sales: SalesDeskRead = {
  askers: [
    { bids: [{ pastDays: 4, sentYmd: '2026-10-30' }, { pastDays: 0, sentYmd: '2026-12-01' }] },
    { bids: [{ pastDays: 12, sentYmd: '2026-10-02' }] },
    { bids: [{ pastDays: 0, sentYmd: '2026-11-28' }] },
  ],
  pile: { estimates: 5 },
  calls: { count: 2 },
}
const bill: BillDeskRead = { leaks: [{ kind: 'no-price' }, { kind: 'never-billed' }, { kind: 'never-billed' }, { kind: 'remainder' }, { kind: 'no-price' }], handMarked: [{}, {}, {}] }

describe('the desks’ readers', () => {
  it('answers readers the chain names, each on the people’s side of its own step', () => {
    const steps = CONSOLE_CHAIN.flatMap((band) => band.steps)
    for (const reader of DESK_READERS) {
      expect(CONSOLE_READERS).toContain(reader)
      const step = steps.find((s) => s.key === DESK_STEPS[reader])
      expect(step?.people.kind === 'line' ? step.people.reader : null).toBe(reader)
    }
  })
})

describe('the Sales desk’s lines', () => {
  it('counts every bid past its asker’s usual answer, with the day the oldest was sent and the desk’s calls', () => {
    const read = bidsPastRead(sales)
    expect(read.count).toBe(2)
    expect(read.oldestYmd).toBe('2026-10-02')
    expect(words(read.more)).toBe('The Sales desk names 2 calls this week.')
    expect(words(bidsPastRead({ ...sales, calls: { count: 1 } }).more)).toBe('The Sales desk names 1 call this week.')
  })

  it('reads a pile with nothing past as an empty line', () => {
    expect(bidsPastRead({ askers: [{ bids: [{ pastDays: 0, sentYmd: '2026-12-01' }] }], pile: { estimates: 0 }, calls: { count: 0 } })).toEqual({ count: 0 })
  })

  it('counts the estimates sent and not answered as the desk does', () => {
    expect(estimatesRead(sales)).toEqual({ count: 5 })
  })
})

describe('the Build desk’s lines', () => {
  it('reads the Stalled tile’s jobs and the Waits tile’s jobs', () => {
    expect(stalledRead({ stalledJobs: 6, waitsJobs: 2 })).toEqual({ count: 6 })
    expect(waitingRead({ stalledJobs: 6, waitsJobs: 2 })).toEqual({ count: 2 })
  })
})

describe('the Bill desk’s lines', () => {
  it('splits the leaks by kind, and the two lines together are every leak', () => {
    expect(noPriceRead(bill)).toEqual({ count: 2 })
    const missed = missedRead(bill)
    expect(missed.count).toBe(3)
    expect(words(missed.more)).toBe('2 finished with nothing billed. 1 with a remainder behind a part bill.')
    expect(noPriceRead(bill).count + missed.count).toBe(bill.leaks.length)
  })

  it('reads no missed billing as an empty line, and counts the hand-marked bills', () => {
    expect(missedRead({ leaks: [{ kind: 'no-price' }], handMarked: [] })).toEqual({ count: 0 })
    expect(handMarkedRead(bill)).toEqual({ count: 3 })
  })
})

describe('the Collect desk’s lines', () => {
  it('splits the call sheet as the sheet does: a statement alone, or a call, with the payers off the sheet apart', () => {
    expect(collectSheetCounts(collect)).toEqual({ calls: 2, statements: 1, waiting: 1 })
    expect(statementsRead(collect)).toEqual({ count: 1 })
    const calls = callsToMakeRead(collect)
    expect(calls.count).toBe(2)
    expect(words(calls.more)).toBe('1 more payer waits off the sheet.')
  })

  it('counts what the Bridge’s own sheet counts, with or without a lien paper beside a move', () => {
    const chip = { words: 'Notice by Dec 16', door: { to: 'desk', jobId: 'j', kind: 'notice', pile: null } } as never
    const theirs = buildCollectSheet(collect.cut, (p) => collectMoveFor(p, { chip, todayYmd: TODAY, dayLabel: (ymd) => ymd, lienHref: () => '/lien-desk' }))
    const ours = collectSheetCounts(collect)
    expect(ours.calls + ours.statements).toBe(theirs.moves)
    expect(ours).toEqual({ calls: theirs.calls, statements: theirs.statements, waiting: theirs.waiting })
  })

  it('counts the bills past the day the payer named', () => {
    expect(brokenRead(collect)).toEqual({ count: 2 })
  })
})

describe('deskSides', () => {
  const reading = { status: 'reading' } as const
  const failed = { status: 'failed' } as const
  const none: DesksInput = { sales: reading, build: reading, noPercent: reading, bill: reading, collect: reading }

  it('draws nothing for a read still on its way', () => {
    const sides = deskSides(none)
    expect(sides.reads.size).toBe(0)
    expect(sides.closed.size).toBe(0)
  })

  it('puts each answered desk on its own steps and says a failed one could not be read', () => {
    const sides = deskSides({ sales: { status: 'ok', value: sales }, build: failed, noPercent: { status: 'ok', value: 4 }, bill: { status: 'ok', value: bill }, collect: { status: 'ok', value: collect } })
    expect(sides.reads.get(sideKey('sales.record', 'people'))?.count).toBe(2)
    expect(sides.reads.get(sideKey('sales.estimate', 'people'))?.count).toBe(5)
    expect(sides.reads.get(sideKey('build.percent', 'people'))).toEqual({ count: 4 })
    expect(sides.closed.get('build.stalled')).toBe(READ_FAILED_WORDS)
    expect(sides.closed.get('build.waits')).toBe(READ_FAILED_WORDS)
    expect(sides.reads.get(sideKey('bill.price', 'people'))?.count).toBe(2)
    expect(sides.reads.get(sideKey('bill.missed', 'people'))?.count).toBe(3)
    expect(sides.reads.get(sideKey('bill.send', 'people'))?.count).toBe(3)
    expect(sides.reads.get(sideKey('collect.statement', 'people'))?.count).toBe(1)
    expect(sides.reads.get(sideKey('collect.call', 'people'))?.count).toBe(2)
    expect(sides.reads.get(sideKey('collect.promise', 'people'))?.count).toBe(2)
  })
})
