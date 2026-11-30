import { describe, expect, it } from 'vitest'
import { GUIDE_WAITS_WORDS, addressIsAGuide, signInWaitingLine } from './signInWaitingLine'
import { plainWordsFailures } from './plainWords'
import { helpGuideAppPath } from './helpShareCard'

describe('the sign-in page says a guide is waiting (finding 555)', () => {
  it('knows a guide’s address in both spellings, the share page’s own among them', () => {
    expect(addressIsAGuide('/help?g=bill-a-customer-and-get-paid&via=share')).toBe(true)
    expect(addressIsAGuide('/help/bill-a-customer-and-get-paid')).toBe(true)
    expect(addressIsAGuide('/help/bill-a-customer-and-get-paid#the-month-rule')).toBe(true)
    expect(addressIsAGuide(helpGuideAppPath('bill-a-customer-and-get-paid'))).toBe(true)
  })

  it('says nothing for any other place, the Help page alone among them', () => {
    for (const address of ['/help', '/help?g=', '/jobs?tab=stages', '/dashboard', '/helpers', '/help/a/b', '', null, undefined, '//help/x', 'https://elsewhere.example/help/x']) {
      expect(addressIsAGuide(address), String(address)).toBe(false)
      expect(signInWaitingLine(address), String(address)).toBeNull()
    }
  })

  it('the line is plain words and names no guide', () => {
    expect(signInWaitingLine('/help?g=bill-a-customer-and-get-paid')).toBe(GUIDE_WAITS_WORDS)
    expect(GUIDE_WAITS_WORDS).toBe('A guide is waiting for you. Sign in and it opens.')
    expect(plainWordsFailures(GUIDE_WAITS_WORDS)).toEqual([])
  })
})
