import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { normalizeAddressKey } from '../developments/notInIt'
import type { AddressScope } from '../addresses/byAddress'
import { FIND_BY_ADDRESS_WORDS, GATHER_PHOTOS_MAX, estimateIsAtAddress, estimateStateWords, gatherSectionCount, gatherSections, gatherSentence, gatherWaitingCount, gatherWaitingSentence, type GatherBid, type GatherEstimate, type GatherJob, type GatherMap, type GatherPhoto, type GatherSupplyInvoice } from './addressGather'
import type { AgreementRow } from './agreementsLedger'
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
    expect(jobs?.lines[1]).toMatchObject({ title: 'J1340 · ZZ Test job j1', door: { kind: 'page', to: '/jobs?edit=j1' }, state: { kind: 'job', status: 'working' }, totalCents: null, waits: '', note: '' })
    expect(jobs?.lines[0]?.title).toBe('J77 · ZZ Test job j2')
    expect(bids?.lines[0]).toMatchObject({ title: 'B214 · ZZ Test bid b1', door: { kind: 'page', to: '/bids?bidId=b1' }, state: { kind: 'bid', outcome: 'won', dateSent: null } })
    expect(estimates?.lines[0]).toMatchObject({ title: 'Estimate 88 · ZZ Test estimate e1', door: { kind: 'page', to: '/estimates/88' }, state: { kind: 'estimate', status: 'sent' }, totalCents: 125000 })
    expect(estimates?.lines[1]).toMatchObject({ title: 'ZZ Test estimate e3', door: { kind: 'page', to: '/estimates' } })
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

describe('the papers, invoices, photos and maps at an address', () => {
  const paper = (id: string, over: Partial<AgreementRow> = {}): AgreementRow => ({
    id,
    kind: 'job_contract',
    source_id: `src-${id}`,
    state: 'signed',
    paper_name: `ZZ Test paper ${id}`,
    with_name: 'ZZ Test Customer',
    job_id: 'j1',
    job_hcp_number: '1340',
    job_click_number: null,
    job_name: 'ZZ Test job j1',
    job_address: QUARRY,
    more_jobs: 0,
    person_id: null,
    person_kind: null,
    at: '2026-11-10T00:00:00Z',
    at_day: '2026-11-10',
    facts: { status: 'signed', signed_at: '2026-11-10T00:00:00Z' },
    ...over,
  })
  const invoice = (id: string, over: Partial<GatherSupplyInvoice> = {}): GatherSupplyInvoice => ({ id, invoice_number: `INV-${id}`, invoice_date: '2026-10-15', amount: 412.5, is_paid: false, link: null, purchase_order_number: null, house: 'ZZ Test Supply', ...over })
  const photo = (over: Partial<GatherPhoto>): GatherPhoto => ({ job_id: null, bid_id: null, taken_at: '2026-10-01T00:00:00Z', ...over })
  const map = (id: string, over: Partial<GatherMap> = {}): GatherMap => ({ id, name: `ZZ Test map ${id}`, created_at: '2026-09-09T00:00:00Z', job_id: 'j1', development_id: null, ...over })
  const base = { jobs: [job('j1', { hcp_number: '1340' }), job('j2')], bids: [bid('b1', { bid_number: 214 })], estimates: [] }
  const today = '2026-11-30'
  const office = (rows: AgreementRow[]) => ({ rows, reader: 'office' as const, todayYmd: today })

  it('each kind has its section after the first three, in the card’s order', () => {
    const sections = gatherSections({ scope: scope(), ...base, agreements: office([paper('a1')]), invoices: [invoice('i1')], photos: [photo({ job_id: 'j1' })], maps: [map('m1')] })
    expect(sections.map((s) => s.title)).toEqual(['Jobs', 'Bids', 'Agreements', 'Supply invoices', 'Photos', 'Painted maps'])
    expect(sections.map(gatherSectionCount)).toEqual(['2 jobs', '1 bid', '1 agreement', '1 supply invoice', '1 photo', '1 painted map'])
  })

  it('a job’s own paper opens its job, and a person’s paper opens People → Contracts on it', () => {
    const sections = gatherSections({ scope: scope(), ...base, agreements: office([paper('a1'), paper('a2', { kind: 'person_agreement', job_id: null, facts: { status: 'sent' }, state: 'waiting', with_name: 'ZZ Test Sub', person_kind: 'sub', at: '2026-11-20T00:00:00Z' })]) })
    const lines = sections.find((s) => s.kind === 'agreement')?.lines ?? []
    expect(lines.map((l) => l.id)).toEqual(['a2', 'a1'])
    expect(lines[1]).toMatchObject({ title: 'ZZ Test paper a1', door: { kind: 'page', to: '/jobs?edit=j1' }, waits: '' })
    expect(lines[1]?.note).toContain('ZZ Test Customer')
    expect(lines[0]?.door).toEqual({ kind: 'page', to: '/people?tab=contracts&doc=src-a2' })
    expect(lines[0]?.state).toMatchObject({ kind: 'agreement', tone: 'waiting' })
  })

  it('a paper that was never sent, or whose email did not go, waits on the office and says so', () => {
    const notSent = paper('a1', { kind: 'customer_agreement', state: 'not_sent', job_id: null, facts: { status: 'pending' } })
    const noEmail = paper('a2', { kind: 'person_agreement', state: 'waiting', job_id: null, facts: { status: 'sent', email_did_not_go: true } })
    const sections = gatherSections({ scope: scope(), ...base, agreements: office([notSent, noEmail, paper('a3')]) })
    const waits = Object.fromEntries((sections.find((s) => s.kind === 'agreement')?.lines ?? []).map((l) => [l.id, l.waits]))
    expect(waits).toEqual({ a1: FIND_BY_ADDRESS_WORDS.waitsNotSent, a2: FIND_BY_ADDRESS_WORDS.waitsEmail, a3: '' })
    expect(gatherWaitingCount(sections)).toBe(2)
    expect(plainSentence(gatherWaitingSentence(sections))).toBe('2 papers here wait on you.')
    expect(plainSentence(gatherWaitingSentence(gatherSections({ scope: scope(), ...base, agreements: office([notSent]) })))).toBe('1 paper here waits on you.')
    expect(gatherWaitingSentence(gatherSections({ scope: scope(), ...base, agreements: office([paper('a3')]) }))).toBe('')
  })

  it('an estimator reads the papers with no press and nothing waiting on them, and a closed role has no section', () => {
    const notSent = paper('a1', { kind: 'customer_agreement', state: 'not_sent', job_id: null, facts: { status: 'pending' } })
    const read = gatherSections({ scope: scope(), ...base, agreements: { rows: [notSent, paper('a2')], reader: 'estimator', todayYmd: today } })
    const lines = read.find((s) => s.kind === 'agreement')?.lines ?? []
    expect(lines.map((l) => [l.door.kind, l.waits])).toEqual([['none', ''], ['none', '']])
    expect(gatherSections({ scope: scope(), ...base, agreements: null }).some((s) => s.kind === 'agreement')).toBe(false)
    expect(gatherSections({ scope: scope(), ...base }).some((s) => s.kind === 'agreement')).toBe(false)
  })

  it('a supply invoice names its house, opens its bill when it has one, and sorts by its own day', () => {
    const sections = gatherSections({ scope: scope(), ...base, invoices: [invoice('i1'), invoice('i2', { invoice_date: '2026-11-02', is_paid: true, link: 'https://example.com/bill.pdf', purchase_order_number: 'PO-7', amount: 1000 })] })
    const lines = sections.find((s) => s.kind === 'supply-invoice')?.lines ?? []
    expect(lines.map((l) => l.id)).toEqual(['i2', 'i1'])
    expect(lines[0]).toMatchObject({ title: 'ZZ Test Supply · Invoice INV-i2', door: { kind: 'link', href: 'https://example.com/bill.pdf' }, note: 'Purchase order PO-7', state: { kind: 'invoice', paid: true }, totalCents: 100000, ymd: '2026-11-02', at: null })
    expect(lines[1]).toMatchObject({ door: { kind: 'none' }, state: { kind: 'invoice', paid: false }, totalCents: 41250 })
  })

  it('photos are one line a job or a bid, with how many and the newest, and the heading counts the photos', () => {
    const photos = [photo({ job_id: 'j1', taken_at: '2026-10-01T00:00:00Z' }), photo({ job_id: 'j1', taken_at: '2026-11-05T00:00:00Z' }), photo({ bid_id: 'b1' }), photo({ job_id: 'j9' }), photo({})]
    const section = gatherSections({ scope: scope(), ...base, photos }).find((s) => s.kind === 'photo')
    expect(section?.lines.map((l) => [l.title, l.note, l.at])).toEqual([
      ['J1340 · ZZ Test job j1', '2 photos', '2026-11-05T00:00:00Z'],
      ['B214 · ZZ Test bid b1', '1 photo', '2026-10-01T00:00:00Z'],
    ])
    expect(section?.lines[0]?.door).toEqual({ kind: 'page', to: '/jobs?edit=j1' })
    expect(section?.count).toBe('5 photos')
    const cut = gatherSections({ scope: scope(), ...base, photos: Array.from({ length: GATHER_PHOTOS_MAX }, () => photo({ job_id: 'j1' })) }).find((s) => s.kind === 'photo')
    expect(cut?.count).toBe('1000 photos or more')
  })

  it('a painted map opens itself, and one that is the development’s says so', () => {
    const inDevelopment = scope({ development: { id: 'd1', name: 'Old Quarry Ranch' } })
    const lines = gatherSections({ scope: inDevelopment, ...base, maps: [map('m1'), map('m2', { job_id: null, development_id: 'd1', created_at: '2026-10-10T00:00:00Z' })] }).find((s) => s.kind === 'painted-map')?.lines ?? []
    expect(lines.map((l) => [l.id, l.door, l.note])).toEqual([
      ['m2', { kind: 'map', mapId: 'm2' }, 'For the development Old Quarry Ranch'],
      ['m1', { kind: 'map', mapId: 'm1' }, ''],
    ])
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
    for (const words of [FIND_BY_ADDRESS_WORDS.lead, FIND_BY_ADDRESS_WORDS.hint, FIND_BY_ADDRESS_WORDS.everyHint, FIND_BY_ADDRESS_WORDS.waitsNotSent, FIND_BY_ADDRESS_WORDS.waitsEmail]) expect(plainWordsFailures(words)).toEqual([])
  })
})
