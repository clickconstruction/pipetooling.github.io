import { describe, expect, it } from 'vitest'
import { contractChangeOrders, type ContractChangeOrderRow } from './contractChangeOrders'
import {
  bidChangeOrderHref,
  bidDoorWords,
  bidWindowHref,
  changeOrderLineTone,
  contractDoors,
  contractNoPrice,
  contractSiteId,
  jobDoorWords,
  lineOnContract,
  siblingChips,
  type ContractStripBid,
  type ContractStripJob,
} from './changeOrderContractStrip'

const PREFIXES = { plumbing: { job: 'JP', bid: 'BP' } }

function bid(over: Partial<ContractStripBid> = {}): ContractStripBid {
  return { id: 'bid-1', bid_number: '412', project_name: 'Cedar Hollow Bldg C', service_type_id: 'plumbing', agreed_value: 184500, bid_value: null, development_id: 'site-bid', address: '410 Cedar Hollow Dr', service_type_name: 'Plumbing', ...over }
}

function job(over: Partial<ContractStripJob> = {}): ContractStripJob {
  return { id: 'job-1', hcp_number: '2231', click_number: null, job_name: 'Cedar Hollow Bldg C', service_type_id: 'plumbing', development_id: 'site-job', ...over }
}

function row(over: Partial<ContractChangeOrderRow>): ContractChangeOrderRow {
  return {
    id: 'co',
    estimate_number: 300,
    title: 'Change order',
    status: 'draft',
    total_cents: 0,
    created_at: '2026-11-10T16:00:00Z',
    sent_at: null,
    acceptor_consented_at: null,
    acceptor_printed_name: null,
    customer_email: null,
    job_ledger_id: null,
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const ROWS = [
  row({ id: 'a', estimate_number: 301, status: 'customer_accepted', job_ledger_id: 'job-1', total_cents: 624000, created_at: '2026-11-10T16:00:00Z' }),
  row({ id: 'b', estimate_number: 309, status: 'declined', total_cents: 930000, created_at: '2026-11-14T16:00:00Z' }),
  row({ id: 'c', estimate_number: 318, status: 'sent', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z' }),
  row({ id: 'd', estimate_number: 322, status: 'draft', total_cents: -139000, created_at: '2026-12-06T16:00:00Z' }),
]

describe('the doors of a contract', () => {
  it('names a bid by its number with the trade prefix, then its name', () => {
    expect(bidDoorWords(bid(), PREFIXES)).toBe('BP412 Cedar Hollow Bldg C')
    expect(bidDoorWords(bid({ bid_number: null }), PREFIXES)).toBe('Cedar Hollow Bldg C')
    expect(bidDoorWords(bid({ bid_number: ' ', project_name: null }), PREFIXES)).toBe('Open the bid')
    // A trade the prefixes do not hold takes the plain letter.
    expect(bidDoorWords(bid({ service_type_id: 'other' }), PREFIXES)).toBe('B412 Cedar Hollow Bldg C')
  })

  it('names a job by its number, the Click number when it has no HCP number, and its name when it has neither', () => {
    expect(jobDoorWords(job(), PREFIXES)).toBe('JP2231')
    expect(jobDoorWords(job({ hcp_number: '', click_number: '88' }), PREFIXES)).toBe('JP88')
    expect(jobDoorWords(job({ hcp_number: null, click_number: null }), PREFIXES)).toBe('Cedar Hollow Bldg C')
    expect(jobDoorWords(job({ hcp_number: null, click_number: null, job_name: ' ' }), PREFIXES)).toBe('Open the job')
  })

  it('opens the bid on its Change Order tab, where the list is', () => {
    expect(bidChangeOrderHref('bid 1')).toBe('/bids?tab=change-order&bidId=bid%201')
  })

  it('reads bid, job, site in that order', () => {
    const doors = contractDoors({ bid: bid(), jobs: [job()], site: { id: 'site-job', name: 'Cedar Hollow Phase 2' }, prefixes: PREFIXES })
    expect(doors.map((d) => `${d.label} ${d.words} ${d.href}`)).toEqual([
      'Bid BP412 Cedar Hollow Bldg C /bids?tab=change-order&bidId=bid-1',
      'Job JP2231 /jobs?edit=job-1',
      'Site Cedar Hollow Phase 2 /developments/site-job',
    ])
  })

  it('draws a job once, and three jobs at most', () => {
    const jobs = [job(), job(), job({ id: 'job-2', hcp_number: '2232' }), job({ id: 'job-3', hcp_number: '2233' }), job({ id: 'job-4', hcp_number: '2234' })]
    const doors = contractDoors({ bid: null, jobs, site: null, prefixes: PREFIXES })
    expect(doors.map((d) => d.words)).toEqual(['JP2231', 'JP2232', 'JP2233'])
  })

  it('has no door for what the change order does not name', () => {
    expect(contractDoors({ bid: null, jobs: [], site: null, prefixes: PREFIXES })).toEqual([])
  })

  it('takes the site from the job before the bid', () => {
    expect(contractSiteId(bid(), [job()])).toBe('site-job')
    expect(contractSiteId(bid(), [job({ development_id: null })])).toBe('site-bid')
    expect(contractSiteId(bid(), [])).toBe('site-bid')
    expect(contractSiteId(null, [])).toBeNull()
  })
})

describe('the other change orders on the contract', () => {
  const list = contractChangeOrders({ bid: bid(), rows: ROWS, now: new Date('2026-12-08T18:00:00Z') })

  it('draws one chip a change order, in the order written, with this one marked and not a door', () => {
    const chips = siblingChips(list, 'c')
    expect(chips.map((c) => c.label)).toEqual(['CO 1 · On the job', 'CO 2 · Declined', 'CO 3 · this one', 'CO 4 · Draft'])
    expect(chips.map((c) => c.href)).toEqual(['/estimates/301', '/estimates/309', null, '/estimates/322'])
    expect(chips.map((c) => c.here)).toEqual([false, false, true, false])
    expect(chips.map((c) => c.tone)).toEqual(['done', 'dead', 'theirs', 'ours'])
  })

  it('leaves out the form kept on the device, which has no page', () => {
    const withDevice = contractChangeOrders({ bid: bid(), rows: ROWS, device: { description: 'Typed', netCents: 100, savedAt: '' } })
    expect(withDevice.lines).toHaveLength(5)
    expect(siblingChips(withDevice, 'a')).toHaveLength(4)
  })

  it('finds this change order on the contract by its id', () => {
    expect(lineOnContract(list, 'c')?.number).toBe(3)
    expect(lineOnContract(list, 'nope')).toBeNull()
  })

  it('gives a line the tone of the step it stands on', () => {
    expect(changeOrderLineTone({ path: ['done', 'done', 'done', 'done', 'ahead'] })).toBe('done')
    expect(changeOrderLineTone({ path: ['done', 'done', 'ours', 'ahead', 'ahead'] })).toBe('ours')
  })
})

describe('a bid that keeps no price (finding 1076)', () => {
  it('says the bid has no bid value yet, with the door to the bid’s own window', () => {
    const list = contractChangeOrders({ bid: { agreed_value: null, bid_value: null }, rows: ROWS })
    expect(list.sum.originalCents).toBeNull()
    expect(list.sum.nowCents).toBeNull()
    expect(contractNoPrice(bid({ agreed_value: null }), list.sum)).toEqual({ words: 'The bid has no bid value yet.', door: { words: 'Open the bid', href: '/bids?tab=bid-board&bidId=bid-1&openBidEdit=1' } })
    // The window, not the row alone (finding 1082): the board opens a bid's window only with openBidEdit=1.
    expect(bidWindowHref('a b')).toBe('/bids?tab=bid-board&bidId=a%20b&openBidEdit=1')
  })

  it('says nothing when the bid has an agreed price or a bid value, a price of zero included', () => {
    for (const priced of [{ agreed_value: 184500, bid_value: null }, { agreed_value: null, bid_value: 9000 }, { agreed_value: 0, bid_value: null }]) {
      const list = contractChangeOrders({ bid: priced, rows: ROWS })
      expect(contractNoPrice(bid(priced), list.sum)).toBeNull()
    }
  })

  it('says nothing when no bid or no sum was read', () => {
    expect(contractNoPrice(null, { originalCents: null })).toBeNull()
    expect(contractNoPrice(bid(), null)).toBeNull()
  })
})
