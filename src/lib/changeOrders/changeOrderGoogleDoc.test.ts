import { describe, expect, it } from 'vitest'
import { changeOrderGoogleDocCopyUrl, savedChangeOrderContractSummary, savedChangeOrderDoc } from './changeOrderGoogleDoc'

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

describe('a saved copy prints what the form’s document prints (card #491, the live walk’s note)', () => {
  const base = {
    row: {
      change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing', reason_for_change: 'Footing moved', impact_on_schedule: 'Change in contract time: 5 days added\nThe crew waits on the footing.', response_requested_by: '2026-12-15' },
      line_items_snapshot: [{ line_item: 'Reroute main', description: '', quantity: 1, unit_price_cents: 1187500, amount_cents: 1187500 }],
    },
    number: 3,
    customerName: 'Ridgeway Builders',
    customerAddress: '1 Main St',
    projectLabel: 'Cedar Hollow Phase 2',
    projectAddress: '456 Job Rd',
  }
  const contract = { bid: { agreed_value: 184500, bid_value: null }, others: [{ status: 'customer_accepted', total_cents: 624000 }, { status: 'declined', total_cents: 930000 }] }
  const order = (text: string, ...words: string[]) => words.map((w) => text.indexOf(w))
  const rising = (at: number[]) => at.every((n, i) => n > -1 && (i === 0 || n > at[i - 1]!))

  it('prints Date issued under the title, the Contract Summary before the schedule and the Terms after it, in the text', () => {
    const doc = savedChangeOrderDoc({ ...base, companyName: 'Click Plumbing and Electrical', dateIssued: '2026-12-09', contract })
    const lines = doc.text.split('\n')
    expect(lines[0]).toBe('Change Order No. 3')
    expect(lines[1]).toBe('Date issued: December 9, 2026')
    expect(rising(order(doc.text, 'Impact on cost:', 'Contract Summary', 'Original contract price: $184,500.00', 'Earlier signed change orders (1): $6,240.00', 'This change order: $11,875.00', 'Revised contract price: $202,615.00', 'Impact on schedule:', 'The crew waits on the footing.', 'Terms', 'Click Plumbing and Electrical'))).toBe(true)
    // The company's name still closes the document, and the terms are the form's own.
    expect(lines[lines.length - 1]).toBe('Click Plumbing and Electrical')
    expect(doc.text).toContain('1. ')
  })

  it('prints the same three in the rich text, each in its own paragraph and in the same order', () => {
    const doc = savedChangeOrderDoc({ ...base, companyName: 'Click Plumbing and Electrical', dateIssued: '2026-12-09', contract })
    expect(doc.html).toContain('Change Order No. 3</strong><br/>Date issued: December 9, 2026</p>')
    expect(rising(order(doc.html, '<strong>Impact on cost</strong>', '<strong>Contract Summary</strong>', 'Revised contract price', '<strong>Impact on schedule</strong>', '<strong>Terms', 'Click Plumbing and Electrical'))).toBe(true)
    // Whole paragraphs only: as many opened as closed, and none inside another.
    expect(doc.html.split('<p ').length).toBe(doc.html.split('</p>').length)
    expect(doc.html).not.toMatch(/<p [^>]*>(?:(?!<\/p>).)*<p /)
  })

  it('prints no contract summary with no bid read or a bid with no price, and still prints the day and the terms', () => {
    for (const none of [null, undefined, { bid: { agreed_value: null, bid_value: null }, others: [] }]) {
      const doc = savedChangeOrderDoc({ ...base, dateIssued: '2026-12-09', contract: none })
      expect(doc.text).not.toContain('Contract Summary')
      expect(doc.html).not.toContain('Contract Summary')
      expect(doc.text).toContain('Date issued: December 9, 2026')
      expect(rising(order(doc.text, 'Impact on schedule:', 'Terms'))).toBe(true)
      expect(rising(order(doc.html, '<strong>Impact on schedule</strong>', '<strong>Terms'))).toBe(true)
    }
  })

  it('prints no day when none is given, and keeps the title alone on its line', () => {
    const doc = savedChangeOrderDoc({ ...base, contract })
    expect(doc.text).not.toContain('Date issued')
    expect(doc.html).toContain('Change Order No. 3</strong></p>')
  })

  it('counts this change order by the lines it prints, and numbers the summary as the contract does', () => {
    const summary = savedChangeOrderContractSummary(contract, 1187500, 3)
    expect(summary).toMatchObject({ originalCents: 18450000, previousCents: 624000, previousCount: 1, thisCents: 1187500, revisedCents: 20261500, number: 3 })
    expect(savedChangeOrderContractSummary(null, 1187500, 3)).toBeNull()
    expect(savedChangeOrderContractSummary(contract, 0, null)?.number).toBe(3)
  })
})
