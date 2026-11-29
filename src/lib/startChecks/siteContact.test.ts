import { describe, expect, it } from 'vitest'
import { siteContactName } from './siteContact'

describe('who we ask on a site, the one rule (finding 476)', () => {
  it('the GC’s contact on the bids comes first, by first name', () => {
    expect(siteContactName({ gcContact: 'Ray Ortiz', siteGc: 'Northgate Builders', jobCustomer: 'Heron Point LLC' })).toBe('Ray')
  })

  it('with no contact, the GC named on the development is who we ask, ahead of anything a job says', () => {
    expect(siteContactName({ siteGc: 'Northgate Builders', jobGc: 'Tidewater Homes', jobCustomer: 'Heron Point LLC' })).toBe('Northgate Builders')
    // The walk’s case: the GC is named on the development and on no job.
    expect(siteContactName({ gcContact: null, siteGc: 'Northgate Builders', jobGc: null, jobCustomer: null })).toBe('Northgate Builders')
  })

  it('then the site’s customer, then the job’s own GC, then the job’s own customer', () => {
    expect(siteContactName({ siteCustomer: 'Heron Point LLC', jobGc: 'Tidewater Homes' })).toBe('Heron Point LLC')
    expect(siteContactName({ jobGc: 'Tidewater Homes', jobCustomer: 'Pat Alder' })).toBe('Tidewater Homes')
    expect(siteContactName({ jobCustomer: 'Pat Alder' })).toBe('Pat Alder')
  })

  it('a blank name is no name, and with none it is the customer, in those words', () => {
    expect(siteContactName({ gcContact: '  ', siteGc: ' ', siteCustomer: '', jobGc: null, jobCustomer: ' Pat Alder ' })).toBe('Pat Alder')
    expect(siteContactName({})).toBe('the customer')
  })
})
