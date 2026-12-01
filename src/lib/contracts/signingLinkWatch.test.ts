/**
 * A signing link shown to the person who signs (punch list #458, step 1): where the paper stands from its row, the
 * words the window says, and how long the link works. Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { plainWordsFailures } from '../plainWords'
import {
  SIGNING_LINK_WINDOW_WORDS,
  signingCodeHint,
  signingLinkFootWords,
  signingLinkLastDayLabel,
  signingLinkSettled,
  signingLinkState,
  signingLinkWords,
  type SigningLinkRow,
} from './signingLinkWatch'

const out = (over: Partial<SigningLinkRow> = {}): SigningLinkRow => ({ status: 'sent', signer_last_viewed_at: null, signer_consented_at: null, signed_at: null, signer_printed_name: null, ...over })

describe('signingLinkState', () => {
  it('a paper that is out and unopened waits', () => {
    expect(signingLinkState(null, out())).toEqual({ kind: 'waiting' })
  })

  it('an opened stamp from before the link was made is not this link being opened', () => {
    const before = '2026-11-20T15:00:00Z'
    expect(signingLinkState(before, out({ signer_last_viewed_at: before }))).toEqual({ kind: 'waiting' })
  })

  it('a stamp that changed since the link was made reads as opened, with its moment', () => {
    expect(signingLinkState('2026-11-20T15:00:00Z', out({ signer_last_viewed_at: '2026-11-30T20:14:00Z' }))).toEqual({ kind: 'opened', at: '2026-11-30T20:14:00Z' })
    // A paper nobody had opened before: the first stamp is this link's.
    expect(signingLinkState(null, out({ signer_last_viewed_at: '2026-11-30T20:14:00Z' }))).toEqual({ kind: 'opened', at: '2026-11-30T20:14:00Z' })
  })

  // Finding 707: a paper whose blank has no value cannot be signed, whoever opened it.
  it('a paper that is out and cannot be signed reads not ready, over waiting and over opened', () => {
    const why = 'The code name has no value. Set Code name under Secrecy on this site.'
    expect(signingLinkState(null, out(), why)).toEqual({ kind: 'notReady', why, openedAt: null })
    expect(signingLinkState(null, out({ signer_last_viewed_at: '2026-11-30T20:14:00Z' }), why)).toEqual({ kind: 'notReady', why, openedAt: '2026-11-30T20:14:00Z' })
    // An old stamp is not this link being opened, held or not.
    expect(signingLinkState('2026-11-20T15:00:00Z', out({ signer_last_viewed_at: '2026-11-20T15:00:00Z' }), why)).toEqual({ kind: 'notReady', why, openedAt: null })
    // No reason, or an empty one, is no hold.
    expect(signingLinkState(null, out(), null)).toEqual({ kind: 'waiting' })
    expect(signingLinkState(null, out(), '  ')).toEqual({ kind: 'waiting' })
  })

  it('a hold never stands over a paper that is signed or no longer out', () => {
    expect(signingLinkState(null, out({ status: 'signed', signer_printed_name: 'Lena Park' }), 'The code name has no value.').kind).toBe('signed')
    expect(signingLinkState(null, out({ status: 'unsent' }), 'The code name has no value.').kind).toBe('gone')
    expect(signingLinkState(null, null, 'The code name has no value.').kind).toBe('gone')
    expect(signingLinkSettled({ kind: 'notReady', why: 'x', openedAt: null })).toBe(false)
  })

  it('not ready says nobody can sign yet, or who opened the link and cannot, then why', () => {
    const why = 'The code name has no value. Set Code name under Secrecy on this site.'
    expect(signingLinkWords({ kind: 'notReady', why, openedAt: null }, 'Lena Park')).toEqual({ chip: 'Not ready to sign', tone: 'held', line: `Nobody can sign it yet. ${why}` })
    expect(signingLinkWords({ kind: 'notReady', why, openedAt: '2026-11-30T20:14:00Z' }, 'Lena Park').line).toBe(`Lena Park opened the link and cannot sign yet. ${why}`)
    expect(signingLinkWords({ kind: 'notReady', why, openedAt: '2026-11-30T20:14:00Z' }, ' ').line).toBe(`They opened the link and cannot sign yet. ${why}`)
  })

  it('with no stamp from before, nothing reads as opened', () => {
    expect(signingLinkState(undefined, out({ signer_last_viewed_at: '2026-11-30T20:14:00Z' }))).toEqual({ kind: 'waiting' })
  })

  it('a signed paper says who signed and when, whatever the stamps say', () => {
    const row = out({ status: 'signed', signer_printed_name: ' Lena Park ', signer_consented_at: '2026-11-30T20:16:00Z', signed_at: '2026-11-30' })
    expect(signingLinkState(undefined, row)).toEqual({ kind: 'signed', by: 'Lena Park', at: '2026-11-30T20:16:00Z', day: '2026-11-30' })
  })

  it('a paper that is gone, or no longer out, is gone', () => {
    expect(signingLinkState(null, null)).toEqual({ kind: 'gone' })
    expect(signingLinkState(null, out({ status: 'unsent' }))).toEqual({ kind: 'gone' })
    expect(signingLinkState(null, out({ status: 'voided' }))).toEqual({ kind: 'gone' })
  })

  it('the window stops reading once the paper is signed or gone', () => {
    expect(signingLinkSettled({ kind: 'waiting' })).toBe(false)
    expect(signingLinkSettled({ kind: 'opened', at: '2026-11-30T20:14:00Z' })).toBe(false)
    expect(signingLinkSettled({ kind: 'signed', by: 'Lena Park', at: null, day: null })).toBe(true)
    expect(signingLinkSettled({ kind: 'gone' })).toBe(true)
  })
})

describe('signingLinkWords', () => {
  it('waiting says nobody has opened it', () => {
    expect(signingLinkWords({ kind: 'waiting' }, 'Lena Park')).toEqual({ chip: 'Waiting', tone: 'waiting', line: 'Nobody has opened it yet.' })
  })

  it('opened says the time in the company zone, and that it is not signed', () => {
    // 20:14 UTC on Nov 30 is 2:14 PM in the company's zone.
    expect(signingLinkWords({ kind: 'opened', at: '2026-11-30T20:14:00Z' }, 'Lena Park')).toEqual({ chip: 'Opened 2:14 PM', tone: 'opened', line: 'Lena Park opened the paper. It is not signed yet.' })
    expect(signingLinkWords({ kind: 'opened', at: 'not a time' }, '  ')).toEqual({ chip: 'Opened', tone: 'opened', line: 'They opened the paper. It is not signed yet.' })
  })

  it('signed names the signer on the chip, and the day and time on the line', () => {
    const words = signingLinkWords({ kind: 'signed', by: 'Lena Park', at: '2026-11-30T20:16:00Z', day: '2026-11-30' }, 'Tallgrass Supply Co.')
    expect(words.chip).toBe('Signed by Lena Park')
    expect(words.tone).toBe('signed')
    expect(plainSentence(words.line)).toBe('Signed Nov 30 at 2:16 PM.')
  })

  it('a signature late in the evening reads on the company day, not the UTC one', () => {
    // 03:30 UTC on Dec 1 is 9:30 PM on Nov 30 in the company's zone.
    expect(plainSentence(signingLinkWords({ kind: 'signed', by: 'Lena Park', at: '2026-12-01T03:30:00Z', day: '2026-11-30' }, null).line)).toBe('Signed Nov 30 at 9:30 PM.')
  })

  it('a signed row with no moment says the day alone, and one with neither says it is signed', () => {
    expect(plainSentence(signingLinkWords({ kind: 'signed', by: '', at: null, day: '2026-11-30' }, null).line)).toBe('Signed Nov 30.')
    expect(signingLinkWords({ kind: 'signed', by: '', at: null, day: null }, null)).toEqual({ chip: 'Signed', tone: 'signed', line: 'It is signed.' })
  })

  it('a paper that is no longer out says its link does not work', () => {
    expect(signingLinkWords({ kind: 'gone' }, 'Lena Park')).toEqual({ chip: 'No longer out', tone: 'gone', line: 'This paper was taken back or replaced. Its link does not work.' })
  })
})

describe('the window’s own words', () => {
  it('the link works 14 days from the moment it is made, on the company calendar', () => {
    // Nov 30, 2:14 PM company time.
    const now = Date.parse('2026-11-30T20:14:00Z')
    expect(signingLinkLastDayLabel(now)).toBe('Dec 14')
    expect(plainSentence(signingLinkFootWords(now, 'Show the signing link', 'Show the code again'))).toBe('The link works until Dec 14. Close this window and press Show the code again on the paper’s line in Agreements to see it again. Show the signing link makes a new link and ends this one.')
    expect(plainSentence(signingLinkFootWords(now, 'Show the signing link'))).toBe('The link works until Dec 14. Close this window and the code is gone. Press Show the signing link for a new one.')
  })

  it('the hint names who points the camera', () => {
    expect(signingCodeHint('Lena Park')).toBe('Lena Park points a phone camera at the code.')
    expect(signingCodeHint(null)).toBe('They point a phone camera at the code.')
  })

  it('every sentence a person reads is plain words', () => {
    const lines = [
      signingLinkWords({ kind: 'waiting' }, 'Lena Park').line,
      signingLinkWords({ kind: 'opened', at: '2026-11-30T20:14:00Z' }, 'Lena Park').line,
      plainSentence(signingLinkWords({ kind: 'signed', by: 'Lena Park', at: '2026-11-30T20:16:00Z', day: '2026-11-30' }, null).line),
      signingLinkWords({ kind: 'gone' }, null).line,
      plainSentence(signingLinkFootWords(Date.parse('2026-11-30T20:14:00Z'), 'Show the signing link')),
      signingCodeHint('Lena Park'),
      SIGNING_LINK_WINDOW_WORDS.made,
      SIGNING_LINK_WINDOW_WORDS.byHand,
      SIGNING_LINK_WINDOW_WORDS.notLive,
    ]
    for (const line of lines) expect(plainWordsFailures(line), line).toEqual([])
  })
})
