import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { normalizeAddressKey } from '../developments/notInIt'
import type { AddressScope } from '../addresses/byAddress'
import { FIND_BY_ADDRESS_WORDS, estimateIsAtAddress, estimateStateWords, gatherSectionCount, gatherSections, gatherSentence, type GatherBid, type GatherEstimate, type GatherJob } from './addressGather'
import { plainWordsFailures } from '../plainWords'

// Every address, name and number here is made up.
const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const QUARRY_LONG = '118 Old Quarry Trail, Sampleton, TX 78000'
const QUARRY_BARN = '118 Old Quarry Trl Barn, Sampleton, TX'
const CANYON = '412 Sample Canyon Dr, Exampleville, TX'

const scope = (over: Partial<AddressScope> = {}): AddressScope => ({
  keys: [normalizeAddressKey(QUARRY), normalizeAddressKey(QUARRY_BARN)],
  address: QUARRY,
  spellings: [QUARRY, QUARRY_LONG, QUARRY_BARN],
  jobIds: ['j1', 'j2'],
  bidIds: ['b1'],
  things: [],
  development: null,
  ...over,
})

const job = (id: string, over: Partial<GatherJob> = {}): GatherJob => ({ id, hcp_number: null, click_number: null, job_name: `ZZ Test job ${id}`, job_address: QUARRY, status: 'working', updated_at: '2026-11-01T00:00:00Z', ...over })
const bid = (id: string, over: Partial<GatherBid> = {}): GatherBid => ({ id, bid_number: null, project_name: `ZZ Test bid ${id}`, address: QUARRY, outcome: null, bid_date_sent: null, updated_at: '2026-10-01T00:00:00Z', ...over })
const estimate = (id: string, over: Partial<GatherEstimate> = {}): GatherEstimate => ({ id, estimate_number: null, title: `ZZ Test estimate ${id}`, status: 'draft', for_address: null, job_ledger_id: null, bid_id: null, total_cents: null, updated_at: '2026-09-01T00:00:00Z', ...over })

describe('an estimate at an address', () => {
  it('names one of the place’s spellings, or is for a job or a bid there', () => {
    expect(estimateIsAtAddress(estimate('e1', { for_address: QUARRY_LONG }), scope())).toBe(true)
    expect(estimateIsAtAddress(estimate('e2', { for_address: QUARRY_BARN }), scope())).toBe(true)
    expect(estimateIsAtAddress(estimate('e3', { job_ledger_id: 'j2' }), scope())).toBe(true)
    expect(estimateIsAtAddress(estimate('e4', { bid_id: 'b1' }), scope())).toBe(true)
  })

  it('is not there for another address, another job, or no address at all', () => {
    expect(estimateIsAtAddress(estimate('e1', { for_address: CANYON }), scope())).toBe(false)
    expect(estimateIsAtAddress(estimate('e2', { job_ledger_id: 'j9', bid_id: 'b9' }), scope())).toBe(false)
    expect(estimateIsAtAddress(estimate('e3'), scope())).toBe(false)
    expect(estimateIsAtAddress(estimate('e4', { for_address: '  ' }), scope({ keys: [''] }))).toBe(false)
  })
})

describe('what one address gathers', () => {
  const sections = gatherSections({
    scope: scope(),
    jobs: [job('j1', { hcp_number: '1340', updated_at: '2026-10-05T00:00:00Z' }), job('j2', { click_number: '77', job_address: QUARRY_LONG, updated_at: '2026-11-20T00:00:00Z' }), job('j9', { job_address: CANYON })],
    bids: [bid('b1', { bid_number: 214, outcome: 'won' })],
    estimates: [estimate('e1', { estimate_number: 88, for_address: QUARRY_BARN, total_cents: 125000, status: 'sent' }), estimate('e2', { for_address: CANYON }), estimate('e3', { job_ledger_id: 'j1' })],
  })

  it('jobs, then bids, then estimates, each newest first, and a row that is not there is left out', () => {
    expect(sections.map((s) => [s.title, s.lines.map((l) => l.id)])).toEqual([
      ['Jobs', ['j2', 'j1']],
      ['Bids', ['b1']],
      ['Estimates', ['e1', 'e3']],
    ])
    expect(sections.map(gatherSectionCount)).toEqual(['2 jobs', '1 bid', '2 estimates'])
  })

  it('a line names the thing, opens its page, and carries what its chip reads', () => {
    const [jobs, bids, estimates] = sections
    expect(jobs?.lines[1]).toMatchObject({ title: 'J1340 · ZZ Test job j1', to: '/jobs?edit=j1', state: { kind: 'job', status: 'working' }, totalCents: null })
    expect(jobs?.lines[0]?.title).toBe('J77 · ZZ Test job j2')
    expect(bids?.lines[0]).toMatchObject({ title: 'B214 · ZZ Test bid b1', to: '/bids?bidId=b1', state: { kind: 'bid', outcome: 'won', dateSent: null } })
    expect(estimates?.lines[0]).toMatchObject({ title: 'Estimate 88 · ZZ Test estimate e1', to: '/estimates/88', state: { kind: 'estimate', status: 'sent' }, totalCents: 125000 })
    expect(estimates?.lines[1]).toMatchObject({ title: 'ZZ Test estimate e3', to: '/estimates' })
  })

  it('a line says how it writes the address only when that is not the heading’s spelling', () => {
    const [jobs, , estimates] = sections
    expect(jobs?.lines.map((l) => l.writtenAs)).toEqual([QUARRY_LONG, ''])
    expect(estimates?.lines.map((l) => l.writtenAs)).toEqual([QUARRY_BARN, ''])
  })

  it('a kind with nothing there has no section, and an address with nothing has none at all', () => {
    expect(gatherSections({ scope: scope({ bidIds: [] }), jobs: [job('j1')], bids: [bid('b1')], estimates: [] }).map((s) => s.kind)).toEqual(['job'])
    expect(gatherSections({ scope: scope({ jobIds: [], bidIds: [] }), jobs: [], bids: [], estimates: [] })).toEqual([])
  })
})

describe('the words', () => {
  it('the heading names the address, its development and how many ways it is written', () => {
    expect(plainSentence(gatherSentence(scope({ spellings: [QUARRY] })))).toBe(`Filed at ${QUARRY}.`)
    expect(plainSentence(gatherSentence(scope()))).toBe(`Filed at ${QUARRY}. It is written 3 ways on file.`)
    expect(plainSentence(gatherSentence(scope({ spellings: [QUARRY], development: { id: 'd1', name: 'Old Quarry Ranch' } })))).toBe(`Filed at ${QUARRY}. It is in the development Old Quarry Ranch.`)
  })

  it('an estimate’s state reads as the Estimates list says it', () => {
    expect(['draft', 'sent', 'declined', 'customer_accepted'].map(estimateStateWords)).toEqual(['Unsent', 'Sent', 'Declined', 'Accepted'])
    expect(estimateStateWords('job_created')).toBe('job created')
    expect(estimateStateWords(null)).toBe('')
  })

  it('the fixed words are plain words', () => {
    for (const words of [FIND_BY_ADDRESS_WORDS.lead, FIND_BY_ADDRESS_WORDS.everyHint, FIND_BY_ADDRESS_WORDS.notYet]) expect(plainWordsFailures(words)).toEqual([])
  })
})
