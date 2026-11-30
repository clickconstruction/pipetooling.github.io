import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LINK_MISSING_KEY } from './linkMissingKey'
import { plainWordsFailures } from '../plainWords'
import { knownPortalRefusal } from './portalFailure'

/**
 * Finding 556: a customer's page opened with no key in its address said only *This link is incomplete.* on four
 * pages, while the portal said the next step. All six read one line now.
 */
const PAGES = ['JobContractSign', 'BidRoom', 'SubmittalRoom', 'SupplyHouseQuotePage', 'CustomerPortal', 'SubPortal']

describe('a link with no key says the next step (finding 556)', () => {
  it('names the step, in plain words', () => {
    expect(LINK_MISSING_KEY).toBe('This link is missing its key. Please use the exact link we sent you.')
    expect(plainWordsFailures(LINK_MISSING_KEY)).toEqual([])
  })

  it('every page that can be opened with no key reads the one line, and none writes its own', () => {
    for (const page of PAGES) {
      const src = readFileSync(`src/pages/${page}.tsx`, 'utf8')
      expect(src, page).toContain('LINK_MISSING_KEY')
      expect(src, page).not.toContain("'This link is incomplete.'")
      expect(src, page).not.toContain("'This link is missing its key.")
    }
  })

  it('the smoke suite finds the page by the same line, never by words of its own', () => {
    // v2.8970 changed the words, and two smoke specs that named the old ones failed on the next deploy.
    for (const spec of ['submittal-room', 'scroll-lock']) {
      const src = readFileSync(`e2e/${spec}.spec.ts`, 'utf8')
      expect(src, spec).toContain("import { LINK_MISSING_KEY } from '../src/lib/portal/linkMissingKey'")
      expect(src, spec).toContain('getByText(LINK_MISSING_KEY)')
      expect(src, spec).not.toContain("getByText('This link is")
    }
  })

  it('a function’s own sentence is still found by its words: that one is not this line', () => {
    expect(knownPortalRefusal('This link is incomplete.')).toBe('saidLinkIncomplete')
    expect(knownPortalRefusal(LINK_MISSING_KEY)).toBeNull()
  })
})
