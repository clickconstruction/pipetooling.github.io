import { describe, expect, it } from 'vitest'
import { changeOrderGoogleDocCopyUrl, savedChangeOrderDoc } from './changeOrderGoogleDoc'

describe('changeOrderGoogleDocCopyUrl', () => {
  const now = new Date(2026, 11, 8, 10, 0, 0)
  it('names the copy for the day and the project', () => {
    const url = changeOrderGoogleDocCopyUrl({ serviceTypeName: 'Plumbing', projectName: 'Cedar Hollow, Phase 2', now })
    expect(url).toBe('https://docs.google.com/document/d/1Xs76a1fAZfj4GGyIQ-wH_x98rtjnfoB7RVt7cMBmPP8/copy?title=ClickChangeOrder%20261208%20Cedar%20Hollow%20Phase%202')
  })
  it('uses the electrical template for an electrical bid, and Project when the bid has no name', () => {
    const url = changeOrderGoogleDocCopyUrl({ serviceTypeName: 'Electrical', projectName: null, now })
    expect(url).toContain('/d/1WO7egdTaavsl3YABBc7cR9va-IwmF9PTdIubxDw7ips/copy')
    expect(url.endsWith('ClickChangeOrder%20261208%20Project')).toBe(true)
  })
  it('uses the plumbing template for every other trade', () => {
    expect(changeOrderGoogleDocCopyUrl({ serviceTypeName: 'HVAC', projectName: 'A', now })).toContain('/d/1Xs76a1fAZfj4GGyIQ-wH_x98rtjnfoB7RVt7cMBmPP8/copy')
    expect(changeOrderGoogleDocCopyUrl({ serviceTypeName: undefined, projectName: 'A', now })).toContain('/d/1Xs76a1fAZfj4GGyIQ-wH_x98rtjnfoB7RVt7cMBmPP8/copy')
  })
})

describe('savedChangeOrderDoc', () => {
  it('builds the document from the saved words and the saved lines', () => {
    const doc = savedChangeOrderDoc({
      row: {
        change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing', reason_for_change: 'Footing moved', impact_on_schedule: 'Change in contract time: 5 days added', response_requested_by: '2026-12-15' },
        line_items_snapshot: [{ line_item: 'Reroute main', description: '', quantity: 1, unit_price_cents: 1187500, amount_cents: 1187500 }],
      },
      number: 3,
      customerName: 'Ridgeway Builders',
      customerAddress: '1 Main St',
      projectLabel: 'Cedar Hollow Phase 2',
      projectAddress: '456 Job Rd',
      companyName: 'Click Plumbing and Electrical',
    })
    expect(doc.text).toContain('Change Order No. 3')
    expect(doc.text).toContain('Ridgeway Builders')
    expect(doc.text).toContain('Reroute 4-inch main at the footing')
    expect(doc.text).toContain('Net change to contract: ')
    expect(doc.text).toContain('11,875.00')
    expect(doc.html).toContain('Change Order No. 3')
    expect(doc.html).toContain('Footing moved')
  })
})
