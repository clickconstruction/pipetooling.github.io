import { describe, expect, it } from 'vitest'
import { bidFollowupsDue, type BidFollowupRow } from '../bids/bidFollowupsDue'
import { agreementsPickHref } from '../documents/agreementsLedger'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS, PAPERS_WAITING_PICK } from './consoleChain'
import { sideKey } from './consoleLoad'
import { SALES_READERS, SALES_STEPS, accountsRead, callsRead, papersQuietAtIso, papersRead, salesSides, type PapersWaiting, type SalesInput } from './consoleSales'
import { READ_FAILED_WORDS } from './onceRead'

const call = (id: string, builderName: string | null, day: string): BidFollowupRow => ({
  id,
  project_name: builderName == null ? null : `Job ${id}`,
  bid_value: 1000,
  bid_date_sent: '2026-10-01',
  outcome: null,
  last_contact: null,
  next_followup_on: day,
  builderName,
})
const papers = (count: number, oldestDay: string | null = null, quiet: number | null = 0): PapersWaiting => ({ count, oldestDay, quiet })
const words = (text: string | null | undefined): string => (text == null ? '' : plainSentence(text))

describe('the Sales band’s readers', () => {
  it('answers readers the chain names, each on the people’s side of its own step', () => {
    const steps = CONSOLE_CHAIN.flatMap((band) => band.steps)
    for (const reader of SALES_READERS) {
      expect(CONSOLE_READERS).toContain(reader)
      const step = steps.find((s) => s.key === SALES_STEPS[reader])
      expect(step?.people.kind).toBe('line')
      expect(step?.people.kind === 'line' ? step.people.reader : null).toBe(reader)
    }
  })
})

describe('callsRead', () => {
  it('counts the builders with a promised call due, and says how many calls and how many are past', () => {
    const due = bidFollowupsDue([call('a', 'Acme', '2026-12-01'), call('b', 'Acme', '2026-12-04'), call('c', 'Birch', '2026-12-04'), call('d', 'Cedar', '2026-12-09')], '2026-12-04')
    const read = callsRead(due)
    expect(read.count).toBe(2)
    expect(words(read.more)).toBe('3 promised calls are due. 1 is past the day picked.')
  })

  it('says one call in the singular, and nothing about the past when none is', () => {
    const read = callsRead(bidFollowupsDue([call('a', 'Acme', '2026-12-04')], '2026-12-04'))
    expect(read.count).toBe(1)
    expect(words(read.more)).toBe('1 promised call is due.')
  })

  it('counts a call with no builder’s name as one to make', () => {
    expect(callsRead({ count: 1, overdueCount: 0, value: 0, names: [] }).count).toBe(1)
  })

  it('reads none due as an empty line', () => {
    expect(callsRead(null)).toEqual({ count: 0 })
    expect(callsRead(bidFollowupsDue([call('d', 'Cedar', '2026-12-09')], '2026-12-04'))).toEqual({ count: 0 })
  })
})

describe('papersRead', () => {
  it('says the count Agreements gave, with the day the oldest was sent', () => {
    const read = papersRead(papers(2, '2026-11-03', 2))
    expect(read.count).toBe(2)
    expect(read.oldestYmd).toBe('2026-11-03')
    expect(words(read.more)).toBe('2 sent 7 days ago or more.')
  })

  it('says nothing about quiet ones when none is, or when that was not read', () => {
    expect(papersRead(papers(1, '2026-12-03', 0)).more).toBeNull()
    expect(papersRead(papers(1, null, null))).toEqual({ count: 1, oldestYmd: null, more: null })
  })

  it('reads no paper out as an empty line', () => {
    expect(papersRead(papers(0))).toEqual({ count: 0 })
  })
})

describe('the line Sign the paper and its door (finding 886)', () => {
  it('opens Agreements on the two chips the line counts by', () => {
    const step = CONSOLE_CHAIN.flatMap((band) => band.steps).find((s) => s.key === SALES_STEPS.papers_unsigned)
    expect(PAPERS_WAITING_PICK).toEqual({ kind: 'jobs', state: 'waiting' })
    expect(step?.people.kind === 'line' ? step.people.door?.to : null).toBe(agreementsPickHref(PAPERS_WAITING_PICK))
    expect(agreementsPickHref(PAPERS_WAITING_PICK)).toBe('/documents?tab=agreements&kind=jobs&state=waiting')
  })

  it('calls a paper quiet from seven days back', () => {
    expect(papersQuietAtIso(Date.parse('2026-12-08T15:00:00Z'))).toBe('2026-12-01T15:00:00.000Z')
  })
})

describe('accountsRead', () => {
  it('counts the won jobs that still owe a house an account, and says how many accounts that is', () => {
    const read = accountsRead({ jobs: 3, houses: 5 })
    expect(read.count).toBe(3)
    expect(words(read.more)).toBe('5 supply-house accounts are still to open.')
  })

  it('says one account in the singular', () => {
    expect(words(accountsRead({ jobs: 1, houses: 1 }).more)).toBe('1 supply-house account is still to open.')
  })

  it('reads no job missing an account as an empty line', () => {
    expect(accountsRead({ jobs: 0, houses: 0 })).toEqual({ count: 0 })
  })

  it('opens Job accounts, the lens that lists them', () => {
    const step = CONSOLE_CHAIN.flatMap((band) => band.steps).find((s) => s.key === SALES_STEPS.job_accounts_missing)
    expect(step?.people.kind === 'line' ? step.people.door?.to : null).toBe('/bids?tab=job-accounts')
  })
})

describe('salesSides', () => {
  const reading: SalesInput = { calls: { status: 'reading' }, papers: { status: 'reading' }, accounts: { status: 'reading' } }

  it('draws nothing for a read still on its way', () => {
    const sides = salesSides(reading)
    expect(sides.reads.size).toBe(0)
    expect(sides.closed.size).toBe(0)
  })

  it('puts each answered read on its own step', () => {
    const sides = salesSides({ calls: { status: 'ok', value: null }, papers: { status: 'ok', value: papers(1, '2026-12-03') }, accounts: { status: 'ok', value: { jobs: 2, houses: 3 } } })
    expect(sides.reads.get(sideKey('sales.chase', 'people'))).toEqual({ count: 0 })
    expect(sides.reads.get(sideKey('sales.account', 'people'))?.count).toBe(2)
    expect(sides.reads.get(sideKey('sales.sign', 'people'))?.count).toBe(1)
  })

  it('says a failed read could not be read, and keeps the other', () => {
    const sides = salesSides({ calls: { status: 'failed' }, papers: { status: 'ok', value: papers(0) }, accounts: { status: 'failed' } })
    expect(sides.closed.get('sales.chase')).toBe(READ_FAILED_WORDS)
    expect(sides.reads.has(sideKey('sales.chase', 'people'))).toBe(false)
    expect(sides.reads.get(sideKey('sales.sign', 'people'))).toEqual({ count: 0 })
    expect(sides.closed.get('sales.account')).toBe(READ_FAILED_WORDS)
  })
})
