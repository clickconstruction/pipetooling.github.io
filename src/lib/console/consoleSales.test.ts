import { describe, expect, it } from 'vitest'
import { bidFollowupsDue, type BidFollowupRow } from '../bids/bidFollowupsDue'
import type { JobContractCoverage } from '../jobs/jobContractCoverage'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS } from './consoleChain'
import { sideKey } from './consoleLoad'
import { SALES_READERS, SALES_STEPS, callsRead, papersRead, salesSides, type SalesInput } from './consoleSales'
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
const sent = (sentAt: string): JobContractCoverage => ({ kind: 'sent', contractId: 'c', revision: 1, sentAt, viewCount: 0, recipientEmail: null })
const signed: JobContractCoverage = { kind: 'signed', source: 'contract', signedAt: null, signerName: null, contractId: 'c', estimateNumber: null, estimateId: null }
const papers = (rows: Array<[string, JobContractCoverage]>, quiet: number) => ({ coverage: new Map(rows), stale: { count: quiet, jobIds: [], oldestDays: null } })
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
  it('counts the agreements out and not signed, with the day the oldest was sent', () => {
    const read = papersRead(papers([['j1', sent('2026-11-20T18:00:00Z')], ['j2', signed], ['j3', sent('2026-11-03T18:00:00Z')], ['j4', { kind: 'none' }]], 2))
    expect(read.count).toBe(2)
    expect(read.oldestYmd).toBe('2026-11-03')
    expect(words(read.more)).toBe('2 sent 7 days ago or more.')
  })

  it('says nothing about quiet ones when none is', () => {
    expect(papersRead(papers([['j1', sent('2026-12-03T18:00:00Z')]], 0)).more).toBeNull()
  })

  it('reads no paper out as an empty line', () => {
    expect(papersRead(papers([['j2', signed]], 0))).toEqual({ count: 0 })
  })
})

describe('salesSides', () => {
  const reading: SalesInput = { calls: { status: 'reading' }, papers: { status: 'reading' } }

  it('draws nothing for a read still on its way', () => {
    const sides = salesSides(reading)
    expect(sides.reads.size).toBe(0)
    expect(sides.closed.size).toBe(0)
  })

  it('puts each answered read on its own step', () => {
    const sides = salesSides({ calls: { status: 'ok', value: null }, papers: { status: 'ok', value: papers([['j1', sent('2026-12-03T18:00:00Z')]], 0) } })
    expect(sides.reads.get(sideKey('sales.chase', 'people'))).toEqual({ count: 0 })
    expect(sides.reads.get(sideKey('sales.sign', 'people'))?.count).toBe(1)
  })

  it('says a failed read could not be read, and keeps the other', () => {
    const sides = salesSides({ calls: { status: 'failed' }, papers: { status: 'ok', value: papers([], 0) } })
    expect(sides.closed.get('sales.chase')).toBe(READ_FAILED_WORDS)
    expect(sides.reads.has(sideKey('sales.chase', 'people'))).toBe(false)
    expect(sides.reads.get(sideKey('sales.sign', 'people'))).toEqual({ count: 0 })
  })
})
