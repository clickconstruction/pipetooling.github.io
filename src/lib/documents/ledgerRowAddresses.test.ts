import { describe, expect, it } from 'vitest'
import { groupByAddress } from '../addresses/byAddress'
import { agreementRowAddresses, bidRowAddresses, estimateRowAddresses, jobRowAddresses, ledgerRowId, paintedMapRowThings, photoRowThings, sentCopyLineThings, supplyInvoiceRowAddresses } from './ledgerRowAddresses'

// Every address here is made up.
const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const CANYON = '412 Sample Canyon Dr, Exampleville, TX'

describe('where a ledger row is', () => {
  it('a job and a bid are at their own address', () => {
    expect(jobRowAddresses({ job_address: QUARRY })).toEqual([QUARRY])
    expect(bidRowAddresses({ address: CANYON })).toEqual([CANYON])
    expect(ledgerRowId({ id: 'r1' })).toBe('r1')
  })

  it('an estimate is at the address it names, or else at its linked job’s', () => {
    expect(estimateRowAddresses({ for_address: QUARRY, jobs_ledger: { job_address: CANYON } })).toEqual([QUARRY])
    expect(estimateRowAddresses({ for_address: '  ', jobs_ledger: { job_address: CANYON } })).toEqual([CANYON])
    expect(estimateRowAddresses({ for_address: null, jobs_ledger: null })).toEqual([undefined])
  })

  it('a supply invoice is at each allocated job’s address, and at none with no job', () => {
    expect(supplyInvoiceRowAddresses({ supply_house_invoice_job_allocations: [{ jobs_ledger: { job_address: QUARRY } }, { jobs_ledger: { job_address: CANYON } }, { jobs_ledger: null }] })).toEqual([QUARRY, CANYON, null])
    expect(supplyInvoiceRowAddresses({ supply_house_invoice_job_allocations: null })).toEqual([])
    expect(supplyInvoiceRowAddresses({})).toEqual([])
  })

  it('sorted, a split invoice stands under both addresses and an unallocated one under No address', () => {
    const invoices = [
      { id: 'i1', supply_house_invoice_job_allocations: [{ jobs_ledger: { job_address: QUARRY } }, { jobs_ledger: { job_address: CANYON } }] },
      { id: 'i2', supply_house_invoice_job_allocations: [] },
      { id: 'i3', supply_house_invoice_job_allocations: [{ jobs_ledger: { job_address: QUARRY } }] },
      { id: 'i4', supply_house_invoice_job_allocations: [{ jobs_ledger: { job_address: null } }] },
    ]
    expect(groupByAddress(invoices, supplyInvoiceRowAddresses).map((g) => [g.address, g.rows.map(ledgerRowId)])).toEqual([
      [QUARRY, ['i1', 'i3']],
      [CANYON, ['i1']],
      ['', ['i2', 'i4']],
    ])
  })

  it('an agreement is at the site its paper names, or else at its job’s address', () => {
    expect(agreementRowAddresses({ site_address: QUARRY, job_address: CANYON })).toEqual([QUARRY])
    expect(agreementRowAddresses({ site_address: null, job_address: CANYON })).toEqual([CANYON])
    expect(agreementRowAddresses({ site_address: ' ', job_address: null })).toEqual([null])
  })

  it('a photo, a painted map and a sent copy hang off their job or bid', () => {
    expect(photoRowThings({ job_id: 'j1', bid_id: null })).toEqual([{ kind: 'job', id: 'j1' }, { kind: 'bid', id: null }])
    expect(paintedMapRowThings({ jobId: 'j1' })).toEqual([{ kind: 'job', id: 'j1' }])
    expect(sentCopyLineThings({ row: { jobIds: ['j1', 'j2'], bidId: 'b1' } })).toEqual([{ kind: 'job', id: 'j1' }, { kind: 'job', id: 'j2' }, { kind: 'bid', id: 'b1' }])
    expect(sentCopyLineThings({ row: {} })).toEqual([{ kind: 'bid', id: undefined }])
  })
})
