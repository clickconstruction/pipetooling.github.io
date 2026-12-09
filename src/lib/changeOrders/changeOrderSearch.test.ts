import { describe, expect, it } from 'vitest'
import { changeOrderQuery, changeOrderSearchResults, withChangeOrderHits, type ChangeOrderSearchRow } from './changeOrderSearch'

const row = (over: Partial<ChangeOrderSearchRow>): ChangeOrderSearchRow => ({
  id: 'co-1',
  estimate_number: 315,
  title: 'Change order for ZZ Test Customer',
  status: 'draft',
  job_ledger_id: null,
  bid_id: null,
  contract_job_id: null,
  change_order_fields: { description_of_change: 'Move the cleanout\nto the east wall' },
  customer: { name: 'ZZ Test Customer' },
  ...over,
})
const JOB = { id: 'job-1', hcp_number: 'ZZ2901', job_name: 'ZZ Test job', job_address: '1 Test St' }
const BID = { id: 'bid-1', bid_number: '648', project_name: 'ZZ Test bid', address: '1 Test St', customer_name: 'ZZ Test Customer' }

describe('changeOrderQuery', () => {
  it('reads CO and a number, however it is typed', () => {
    for (const q of ['CO 315', 'co315', 'Co #315', 'CO-315', 'c.o. 315', 'change order 315', 'Change Orders #315', '  co  315  ']) {
      expect(changeOrderQuery(q), q).toEqual({ number: 315, text: '315' })
    }
  })

  it('reads CO and words as words to find a job or a bid by', () => {
    expect(changeOrderQuery('CO BP648')).toEqual({ number: null, text: 'BP648' })
    expect(changeOrderQuery('change order ZZ Test job')).toEqual({ number: null, text: 'ZZ Test job' })
    expect(changeOrderQuery('co 315 main')).toEqual({ number: null, text: '315 main' })
  })

  it('asks nothing of words that are not a change order search', () => {
    for (const q of ['', 'co', 'CO ', 'change order', 'copper', 'cold water', 'costco 315', 'co x', '315', 'E315', 'coco 12']) {
      expect(changeOrderQuery(q), q).toBeNull()
    }
  })
})

describe('changeOrderSearchResults', () => {
  it('draws a change order as an estimate row that says what changed, where it stands and its job', () => {
    const got = changeOrderSearchResults({ number: null, text: 'ZZ2901' }, { rows: [row({ contract_job_id: 'job-1', status: 'sent' })], jobs: [JOB], bids: [] }, {})
    expect(got).toEqual([{ source: 'estimate', id: 'co-1', estimate_number: 315, title: 'Change order · Move the cleanout', customer_name: 'ZZ Test Customer', subtitle: 'Sent · JZZ2901 · ZZ Test job' }])
  })

  it('names the bid when the words found no job, and the customer when they found neither', () => {
    const onBid = changeOrderSearchResults({ number: null, text: '648' }, { rows: [row({ bid_id: 'bid-1' })], jobs: [], bids: [BID] }, {})
    expect(onBid[0]!.subtitle).toBe('Draft · B648 · ZZ Test bid')
    const alone = changeOrderSearchResults({ number: 315, text: '315' }, { rows: [row({})], jobs: [], bids: [] }, {})
    expect(alone[0]!.subtitle).toBe('Draft · ZZ Test Customer')
  })

  it('says On the job for a signed change order that is on its job', () => {
    const got = changeOrderSearchResults({ number: 315, text: '315' }, { rows: [row({ status: 'customer_accepted', job_ledger_id: 'job-1', customer: null })], jobs: [JOB], bids: [] }, {})
    expect(got[0]!.subtitle).toBe('On the job · JZZ2901 · ZZ Test job')
  })

  it('puts the number’s own change order first, then the newest, and draws none twice', () => {
    const rows = [row({ id: 'a', estimate_number: 400 }), row({ id: 'own', estimate_number: 315 }), row({ id: 'b', estimate_number: 390 }), row({ id: 'own', estimate_number: 315 })]
    const got = changeOrderSearchResults({ number: 315, text: '315' }, { rows, jobs: [], bids: [] }, {})
    expect(got.map((r) => r.id)).toEqual(['own', 'a', 'b'])
  })

  it('falls back to the title with no description written', () => {
    const got = changeOrderSearchResults({ number: 315, text: '315' }, { rows: [row({ change_order_fields: null, title: '' })], jobs: [], bids: [] }, {})
    expect(got[0]!.title).toBe('Change order · Change order')
  })
})

describe('withChangeOrderHits', () => {
  it('leads with the change orders and drops the same estimate from the rest', () => {
    const hits = [{ source: 'estimate', id: 'co-1' }]
    const rest = [{ source: 'job', id: 'co-1' }, { source: 'estimate', id: 'co-1' }, { source: 'estimate', id: 'e-2' }]
    expect(withChangeOrderHits(hits, rest)).toEqual([{ source: 'estimate', id: 'co-1' }, { source: 'job', id: 'co-1' }, { source: 'estimate', id: 'e-2' }])
  })
})
