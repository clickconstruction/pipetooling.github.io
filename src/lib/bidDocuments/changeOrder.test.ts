import { describe, expect, it } from 'vitest'
import { buildChangeOrderHtml, buildChangeOrderText, type ChangeOrderFormData } from './changeOrder'
import { summarizeChangeOrderContract } from './changeOrderContract'

function form(p: Partial<ChangeOrderFormData> = {}): ChangeOrderFormData {
  return {
    bidSubmittedDate: p.bidSubmittedDate ?? '2026-01-01',
    submittedTo: p.submittedTo ?? 'General Contractor',
    companyName: p.companyName ?? 'Click Plumbing',
    contactPerson: p.contactPerson ?? 'Jane',
    phoneEmail: p.phoneEmail ?? 'jane@example.com',
    responseRequestDate: p.responseRequestDate ?? '2026-01-08',
    detailedDescriptionOfChange: p.detailedDescriptionOfChange ?? 'Reroute the 3in waste line around the new beam.',
    reasonForChange: p.reasonForChange ?? 'Structural beam added after bid.',
    impactOnCost: p.impactOnCost ?? '+$1,200',
    impactOnSchedule: p.impactOnSchedule ?? '+2 days',
    costLines: p.costLines,
    scheduleDays: p.scheduleDays,
    revisedCompletionDate: p.revisedCompletionDate,
  }
}

describe('buildChangeOrderHtml', () => {
  it('includes all four labeled sections', () => {
    const html = buildChangeOrderHtml('John Doe', '123 Main St, Austin, TX', 'Acme Tower', '456 Job Rd, Austin, TX', form())
    expect(html).toContain('<strong>Detailed Description of the Change</strong>')
    expect(html).toContain('<strong>Reason for the Change</strong>')
    expect(html).toContain('<strong>Impact on Cost (Contract Sum Adjustment)</strong>')
    expect(html).toContain('<strong>Impact on Schedule (Contract Time Adjustment)</strong>')
  })

  it('escapes HTML and converts newlines to <br/>', () => {
    const html = buildChangeOrderHtml('A & B', 'addr', 'P <x>', 'paddr', form({ detailedDescriptionOfChange: 'line1\nline2' }))
    expect(html).toContain('A &amp; B')
    expect(html).toContain('P &lt;x&gt;')
    expect(html).toContain('line1<br/>line2')
  })

  it('renders em dashes for empty required fields', () => {
    const html = buildChangeOrderHtml('n', 'a', 'p', 'pa', form({ detailedDescriptionOfChange: '', reasonForChange: '' }))
    // empty description/reason collapse to the literal em dash placeholder
    expect(html).toContain('<p style="margin: 0 0 0.5em 0">—</p>')
  })
})

describe('buildChangeOrderText', () => {
  it('produces a plain-text document with unescaped content', () => {
    const text = buildChangeOrderText('A & B', '123 Main St, Austin, TX', 'Acme Tower', '456 Job Rd, Austin, TX', form())
    expect(text).toContain('A & B')
    expect(text).toContain('Detailed Description of the Change')
    expect(text).toContain('Reroute the 3in waste line around the new beam.')
    expect(text).not.toContain('<br/>')
  })
})

describe('cost lines in the document', () => {
  const costLines = [
    { id: '1', item: 'Underground cistern tank', quantity: '2', unitPrice: '15617' },
    { id: '2', item: 'Credit: vertical tank, deleted', quantity: '', unitPrice: '-10999.99' },
  ]

  it('the HTML draws a table with the net and keeps the typed text as a note', () => {
    const html = buildChangeOrderHtml('n', 'a', 'p', 'pa', form({ impactOnCost: 'Pricing holds 14 days.', costLines }))
    expect(html).toContain('<strong>Unit price</strong>')
    expect(html).toContain('Underground cistern tank')
    expect(html).toContain('$31,234.00')
    expect(html).toContain('−$10,999.99')
    expect(html).toContain('<strong>Net change to contract</strong>')
    expect(html).toContain('$20,234.01')
    expect(html).toContain('Pricing holds 14 days.')
  })

  it('the text lists a row a line', () => {
    const text = buildChangeOrderText('n', 'a', 'p', 'pa', form({ impactOnCost: '', costLines }))
    expect(text).toContain('Underground cistern tank: 2 × $15,617.00 = $31,234.00')
    expect(text).toContain('Net change to contract: $20,234.01')
  })

  it('with no priced line the typed text stands alone, as before', () => {
    const text = buildChangeOrderText('n', 'a', 'p', 'pa', form({ impactOnCost: '+$1,200', costLines: [] }))
    expect(text).toContain('Impact on Cost (Contract Sum Adjustment)\n+$1,200')
  })
})

describe('the contract summary in the document', () => {
  const contract = summarizeChangeOrderContract({
    bid: { agreed_value: 50000 },
    prior: [{ status: 'customer_accepted', total_cents: 245000 }],
    thisCents: 120000,
  })

  it('prints the four lines after the cost, the revised price last', () => {
    const text = buildChangeOrderText('n', 'a', 'p', 'pa', form(), { contract })
    expect(text).toContain(
      'Contract Summary\nOriginal contract price: $50,000.00\nEarlier signed change orders (1): $2,450.00\nThis change order: $1,200.00\nRevised contract price: $53,650.00',
    )
    expect(text.indexOf('Contract Summary')).toBeGreaterThan(text.indexOf('Impact on Cost'))
    expect(text.indexOf('Contract Summary')).toBeLessThan(text.indexOf('Impact on Schedule'))
    const html = buildChangeOrderHtml('n', 'a', 'p', 'pa', form(), { contract })
    expect(html).toContain('<strong>Contract Summary</strong>')
    expect(html).toContain('<strong>Revised contract price</strong>')
    expect(html).toContain('<strong>$53,650.00</strong>')
  })

  it('a bid with no price prints no summary, and a document with none asked for reads as before', () => {
    const none = summarizeChangeOrderContract({ bid: {}, prior: [], thisCents: 120000 })
    expect(buildChangeOrderText('n', 'a', 'p', 'pa', form(), { contract: none })).not.toContain('Contract Summary')
    expect(buildChangeOrderText('n', 'a', 'p', 'pa', form())).toBe(buildChangeOrderText('n', 'a', 'p', 'pa', form(), {}))
  })

  it('a change with no figure yet leaves its line and the revised price as dashes', () => {
    const open = summarizeChangeOrderContract({ bid: { bid_value: 50000 }, prior: [], thisCents: null })
    const text = buildChangeOrderText('n', 'a', 'p', 'pa', form(), { contract: open })
    expect(text).toContain('This change order: —\nRevised contract price: —')
  })
})

describe('items not yet priced in the document', () => {
  const costLines = [
    { id: '1', item: 'Tank', quantity: '2', unitPrice: '100' },
    { id: '2', item: 'Larger <excavator>', quantity: '', unitPrice: '' },
  ]

  it('they print under their own heading after the net, escaped', () => {
    const html = buildChangeOrderHtml('n', 'a', 'p', 'pa', form({ impactOnCost: '', costLines }))
    expect(html).toContain('<strong>Not yet priced</strong><br/>• Larger &lt;excavator&gt;<br/>These items are not in the amount above.')
    expect(html.indexOf('Not yet priced')).toBeGreaterThan(html.indexOf('Net change to contract'))
    const text = buildChangeOrderText('n', 'a', 'p', 'pa', form({ impactOnCost: '', costLines }))
    expect(text).toContain('Net change to contract: $200.00\n\nNot yet priced\n- Larger <excavator>')
  })

  it('with nothing priced at all they still print, under the typed note', () => {
    const text = buildChangeOrderText('n', 'a', 'p', 'pa', form({ impactOnCost: 'Pricing to follow.', costLines: [costLines[1]!] }))
    expect(text).toContain('Pricing to follow.\n\nNot yet priced\n- Larger <excavator>')
  })
})

describe('days and the revised date in the document', () => {
  it('print as their own lines above the narrative', () => {
    const f = form({ scheduleDays: '14', revisedCompletionDate: '2027-01-15', impactOnSchedule: 'Tank delivery sets the dig date.' })
    const text = buildChangeOrderText('n', 'a', 'p', 'pa', f)
    expect(text).toContain(
      'Impact on Schedule (Contract Time Adjustment)\nChange in contract time: 14 days added\nRevised completion date: January 15, 2027\n\nTank delivery sets the dig date.',
    )
    const html = buildChangeOrderHtml('n', 'a', 'p', 'pa', f)
    expect(html).toContain('Change in contract time: <strong>14 days added</strong><br/>Revised completion date: <strong>January 15, 2027</strong><br/><br/>Tank delivery sets the dig date.')
  })

  it('with neither stated the narrative reads as before', () => {
    expect(buildChangeOrderText('n', 'a', 'p', 'pa', form())).toContain('Impact on Schedule (Contract Time Adjustment)\n+2 days')
  })
})

describe('the heading, the terms and the signatures', () => {
  it('the document opens with its number and the day it is issued', () => {
    const text = buildChangeOrderText('Kestrin Contracting', 'a', 'p', 'pa', form(), { number: 2, dateIssued: '2026-12-07' })
    expect(text.startsWith('Change Order No. 2\nDate issued: December 7, 2026\n\nKestrin Contracting')).toBe(true)
    const html = buildChangeOrderHtml('Kestrin Contracting', 'a', 'p', 'pa', form(), { number: 2, dateIssued: '2026-12-07' })
    expect(html).toContain('<strong style="font-size: 1.25em">Change Order No. 2</strong><br/>Date issued: December 7, 2026')
  })

  it('with no number known the heading stands without one', () => {
    expect(buildChangeOrderText('n', 'a', 'p', 'pa', form()).startsWith('Change Order\n\nn')).toBe(true)
  })

  it('it closes with the terms and a place for each party to sign', () => {
    const text = buildChangeOrderText('Kestrin Contracting', 'a', 'p', 'pa', form({ companyName: 'Harbor Plumbing' }))
    expect(text).toContain('Terms\n1. This change order amends the contract')
    expect(text).toContain('Accepted by\nContractor: Harbor Plumbing\nSignature: ')
    expect(text).toContain('Customer: Kestrin Contracting\nSignature: ')
    expect(text.indexOf('Terms\n1.')).toBeGreaterThan(text.indexOf('Impact on Schedule'))
    expect(text.indexOf('Accepted by')).toBeGreaterThan(text.indexOf('Terms\n1.'))
    const html = buildChangeOrderHtml('A & B', 'a', 'p', 'pa', form())
    expect(html).toContain('<strong>Terms</strong>')
    expect(html).toContain('<strong>Accepted by</strong>')
    expect(html).toContain('Customer: A &amp; B<br/>Signature: ')
  })
})
