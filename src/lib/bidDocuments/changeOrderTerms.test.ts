import { describe, expect, it } from 'vitest'
import { CHANGE_ORDER_STANDARD_TERMS, changeOrderHeading, changeOrderParties, changeOrderTermsText, signatureBlockLines } from './changeOrderTerms'

describe('changeOrderHeading', () => {
  it('carries the number when it is known', () => {
    expect(changeOrderHeading(2)).toBe('Change Order No. 2')
    expect(changeOrderHeading(null)).toBe('Change Order')
    expect(changeOrderHeading(undefined)).toBe('Change Order')
    expect(changeOrderHeading(0)).toBe('Change Order')
  })
})

describe('the standard terms', () => {
  it('are numbered, one a line', () => {
    const lines = changeOrderTermsText().split('\n')
    expect(lines).toHaveLength(CHANGE_ORDER_STANDARD_TERMS.length)
    expect(lines[0]).toMatch(/^1\. This change order amends the contract/)
    expect(lines[lines.length - 1]).toMatch(/^5\. Work under this change order starts once both parties have signed it\.$/)
  })

  it('cover an item with no price, since the form can print one', () => {
    expect(changeOrderTermsText()).toContain('not yet priced')
  })
})

describe('the signature blocks', () => {
  it('name each party and leave a line to sign, date and print', () => {
    const [contractor, customer] = changeOrderParties('Harbor Plumbing', 'Kestrin Contracting')
    expect(signatureBlockLines(contractor!)[0]).toBe('Contractor: Harbor Plumbing')
    const lines = signatureBlockLines(customer!)
    expect(lines[0]).toBe('Customer: Kestrin Contracting')
    expect(lines[1]).toMatch(/^Signature: _+ {2}Date: _+$/)
    expect(lines[2]).toMatch(/^Printed name: _+$/)
  })

  it('a party with no name gets a line to write it on', () => {
    expect(signatureBlockLines({ role: 'Customer', name: '—' })[0]).toMatch(/^Customer: _+$/)
  })
})
