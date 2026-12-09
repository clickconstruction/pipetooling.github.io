import { describe, expect, it } from 'vitest'
import { ESTIMATE_LIST_FOR_STRAY_WORDS, estimateListFor, estimateListShowsFor, type EstimateListForRow } from './estimateListFor'
import { buildLedgerPrefixMap } from '../ledgerDisplayPrefixes'
import { ESTIMATE_LIST_SELECT } from './estimateListRows'

const PREFIXES = buildLedgerPrefixMap([{ id: 'trade-p', ledger_job_prefix: 'JP', ledger_bid_prefix: 'BP' }])

function row(over: Partial<EstimateListForRow> = {}): EstimateListForRow {
  return { doc_kind: 'change_order', bid_id: null, job_ledger_id: null, bids: null, jobs_ledger: null, ...over }
}

const BID = { id: 'bid-1', bid_number: '412', project_name: 'Cedar Hollow Lot 9', service_type_id: 'trade-p' }
const JOB = { hcp_number: '2087', click_number: null, job_name: 'Cedar Hollow Lot 9', service_type_id: 'trade-p' }

describe('the Estimates list’s For column', () => {
  it('a plain estimate has no For, with a job or without', () => {
    expect(estimateListFor(row({ doc_kind: 'estimate' }), PREFIXES)).toEqual({ kind: 'none' })
    expect(estimateListFor(row({ doc_kind: 'estimate', job_ledger_id: 'job-1', jobs_ledger: JOB }), PREFIXES)).toEqual({ kind: 'none' })
    expect(estimateListFor(row({ doc_kind: null }), PREFIXES)).toEqual({ kind: 'none' })
  })

  it('a bid’s proposal has no For either, though it carries a bid', () => {
    expect(estimateListFor(row({ doc_kind: 'bid_proposal', bid_id: 'bid-1', bids: BID }), PREFIXES)).toEqual({ kind: 'none' })
  })

  it('a change order on a bid names the bid, and the door lands on the bid’s Change Order tab', () => {
    expect(estimateListFor(row({ bid_id: 'bid-1', bids: BID }), PREFIXES)).toEqual({
      kind: 'doors',
      doors: [{ kind: 'bid', label: 'Bid', words: 'BP412 Cedar Hollow Lot 9', href: '/bids?tab=change-order&bidId=bid-1' }],
    })
  })

  it('a change order on a job names the job by its number with the trade’s letters', () => {
    expect(estimateListFor(row({ job_ledger_id: 'job-1', jobs_ledger: JOB }), PREFIXES)).toEqual({
      kind: 'doors',
      doors: [{ kind: 'job', label: 'Job', words: 'JP2087', href: '/jobs?edit=job-1' }],
    })
  })

  it('on both, the bid reads first and the job second', () => {
    const got = estimateListFor(row({ bid_id: 'bid-1', bids: BID, job_ledger_id: 'job-1', jobs_ledger: JOB }), PREFIXES)
    expect(got.kind === 'doors' ? got.doors.map((d) => `${d.label} ${d.words}`) : []).toEqual(['Bid BP412 Cedar Hollow Lot 9', 'Job JP2087'])
  })

  it('a job read by its number alone still names it, with the plain letter', () => {
    const got = estimateListFor(row({ job_ledger_id: 'job-1', jobs_ledger: { hcp_number: '2087' } }), PREFIXES)
    expect(got).toEqual({ kind: 'doors', doors: [{ kind: 'job', label: 'Job', words: 'J2087', href: '/jobs?edit=job-1' }] })
  })

  it('a job with no number takes its name, and one the read left out still gets a door', () => {
    const named = estimateListFor(row({ job_ledger_id: 'job-1', jobs_ledger: { ...JOB, hcp_number: null } }), PREFIXES)
    expect(named.kind === 'doors' ? named.doors[0]?.words : '').toBe('Cedar Hollow Lot 9')
    const bare = estimateListFor(row({ job_ledger_id: 'job-1', jobs_ledger: null }), PREFIXES)
    expect(bare.kind === 'doors' ? bare.doors[0] : null).toEqual({ kind: 'job', label: 'Job', words: 'Open the job', href: '/jobs?edit=job-1' })
  })

  it('a change order on no bid and no job says so', () => {
    expect(estimateListFor(row(), PREFIXES)).toEqual({ kind: 'stray', words: ESTIMATE_LIST_FOR_STRAY_WORDS })
    expect(ESTIMATE_LIST_FOR_STRAY_WORDS).toBe('not on a bid yet')
  })

  it('a change order on a bid the reader cannot open stays quiet: it is not stray, and it has no door', () => {
    expect(estimateListFor(row({ bid_id: 'bid-1', bids: null }), PREFIXES)).toEqual({ kind: 'none' })
    // Its job still reads.
    const got = estimateListFor(row({ bid_id: 'bid-1', bids: null, job_ledger_id: 'job-1', jobs_ledger: JOB }), PREFIXES)
    expect(got.kind === 'doors' ? got.doors.map((d) => d.kind) : []).toEqual(['job'])
  })

  it('a bid row with no bid id is not read as the bid', () => {
    expect(estimateListFor(row({ bid_id: null, bids: BID }), PREFIXES)).toEqual({ kind: 'stray', words: 'not on a bid yet' })
  })

  it('the door’s address escapes an odd id', () => {
    const got = estimateListFor(row({ job_ledger_id: 'a b&c', jobs_ledger: JOB }), PREFIXES)
    expect(got.kind === 'doors' ? got.doors[0]?.href : '').toBe('/jobs?edit=a%20b%26c')
  })

  it('the column shows when a row is a change order, and only then', () => {
    expect(estimateListShowsFor([])).toBe(false)
    expect(estimateListShowsFor([row({ doc_kind: 'estimate', job_ledger_id: 'job-1' }), row({ doc_kind: 'bid_proposal', bid_id: 'bid-1' })])).toBe(false)
    expect(estimateListShowsFor([row({ doc_kind: 'estimate' }), row()])).toBe(true)
  })
})

describe('the list’s read', () => {
  it('names the key on the job and on the bid, so a second key between the tables cannot take the list down', () => {
    // Finding 1058: estimates holds two keys to jobs_ledger, and an embed with no key named is refused.
    expect(ESTIMATE_LIST_SELECT).toContain('jobs_ledger!estimates_job_ledger_id_fkey(hcp_number, click_number, job_name, service_type_id)')
    expect(ESTIMATE_LIST_SELECT).toContain('bids!estimates_bid_id_fkey(id, bid_number, project_name, service_type_id)')
    expect(/(^|[^_a-zA-Z!])(jobs_ledger|bids) ?\(/.test(ESTIMATE_LIST_SELECT)).toBe(false)
  })
})
