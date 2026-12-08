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

describe('the sign-in page says a link is waiting (punch list #439)', () => {
  it('one plain line for a site’s link, with nothing of the site in it', () => {
    expect(signInWaitingLine('/documents?tab=agreements&site=k7q2m9x4t3hd')).toBe('Sign in to open this link.')
    expect(plainWordsFailures('Sign in to open this link.')).toEqual([])
  })

  it('says nothing for the Agreements tab with no id, or for another tab', () => {
    for (const address of ['/documents?tab=agreements', '/documents?tab=agreements&site=', '/documents?tab=jobs&site=k7q2m9x4t3hd', '/jobs?tab=agreements&site=k7q2m9x4t3hd', '//documents?tab=agreements&site=x']) {
      expect(signInWaitingLine(address), address).toBeNull()
    }
  })
})
