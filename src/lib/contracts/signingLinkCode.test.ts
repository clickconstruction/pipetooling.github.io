import { describe, expect, it } from 'vitest'
import { SIGNING_CODE_MARK_RATIO, isShortSigningCode, signingLinkCodeDraw } from './signingLinkCode'

const SHORT = 'HTTPS://PRTS.CO/G/S/0123456789ABCDE'
const OLD_CODE = `https://clicktooling.com/contract/code?c=${'b'.repeat(64)}`
const ONE_PERSON = `https://clicktooling.com/contract/accept?t=${'b'.repeat(64)}`

describe('how a signing link’s code is drawn (punch list #471, step 2)', () => {
  it('a signing code’s short address is the highest level with the mark, a fifth of the code’s width', () => {
    expect(SIGNING_CODE_MARK_RATIO).toBe(0.2)
    expect(signingLinkCodeDraw(SHORT, 216)).toEqual({ level: 'H', markPx: 43 })
    expect(signingLinkCodeDraw(SHORT, 168)).toEqual({ level: 'H', markPx: 34 })
    expect(signingLinkCodeDraw('http://localhost:5173/g/s/0123456789abcde', 216)).toEqual({ level: 'H', markPx: 43 })
  })

  it('every long address stays the plain code it was: one person’s link, and a code made before v2.9162', () => {
    expect(signingLinkCodeDraw(ONE_PERSON, 216)).toEqual({ level: 'M', markPx: 0 })
    expect(signingLinkCodeDraw(OLD_CODE, 216)).toEqual({ level: 'M', markPx: 0 })
    expect(signingLinkCodeDraw('', 216)).toEqual({ level: 'M', markPx: 0 })
  })

  it('tells the short address by its path and its token, never by a look-alike', () => {
    expect(isShortSigningCode(SHORT)).toBe(true)
    expect(isShortSigningCode('https://clicktooling.com/g/s/not-a-token')).toBe(false)
    expect(isShortSigningCode('https://clicktooling.com/g/some-guide/')).toBe(false)
    // An old code's token is long, wherever it rides.
    expect(isShortSigningCode(`https://clicktooling.com/g/s/${'b'.repeat(64)}`)).toBe(false)
  })
})
