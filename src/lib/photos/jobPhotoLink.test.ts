import { describe, expect, it } from 'vitest'
import {
  JOB_PHOTO_LINK_BYTES,
  JOB_PHOTO_LINK_DAYS,
  linkCutThreadLine,
  linkHandPress,
  linkHandUrl,
  linkHashHex,
  linkHeldWords,
  linkLine,
  linkLines,
  linkMakePress,
  linkRow,
  linkSet,
  linkShareText,
  linkState,
  linkThreadLine,
  linkToken,
  linkUrl,
  type JobPhotoLinkRow,
} from './jobPhotoLink'
import { photoShareTokenShape } from './photoSharePage'
import { PHOTO_SHARE_DAYS, PHOTO_SHARE_TOKEN_BYTES, photoShareToken, photoShareTokenShape as edgeTokenShape } from '../../../supabase/functions/_shared/photoShare'

const NOW = new Date('2026-12-08T18:00:00Z')
const row = (over: Partial<JobPhotoLinkRow> = {}): JobPhotoLinkRow => ({
  id: 'l1',
  photo_ids: ['p1', 'p2'],
  made_by: 'u1',
  made_at: '2026-12-08T17:00:00Z',
  ends_at: '2027-01-07T17:00:00Z',
  cut_at: null,
  opens: 0,
  last_opened_at: null,
  ...over,
})

describe('a link’s token', () => {
  it('is made as the function’s own file makes one, and both sides take its shape', () => {
    const bytes = new Uint8Array(JOB_PHOTO_LINK_BYTES).map((_, i) => (i * 37 + 250) % 256)
    const token = linkToken(bytes)
    expect(token).toBe(photoShareToken(bytes))
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(photoShareTokenShape(token)).toBe(true)
    expect(edgeTokenShape(token)).toBe(true)
    expect(JOB_PHOTO_LINK_BYTES).toBe(PHOTO_SHARE_TOKEN_BYTES)
    expect(JOB_PHOTO_LINK_DAYS).toBe(PHOTO_SHARE_DAYS)
  })

  it('the hash is lower-case hex, two letters a byte', () => {
    expect(linkHashHex(new Uint8Array([0, 1, 15, 16, 255]))).toBe('00010f10ff')
    expect(linkHashHex(new Uint8Array([171, 205]).buffer)).toBe('abcd')
  })

  it('the address is the site’s origin and the page’s path', () => {
    expect(linkUrl('https://example.test/', 'abcDEF_-0123456789xy')).toBe('https://example.test/ph/abcDEF_-0123456789xy')
  })

  it('the production app hands the link out on the short host, its letters kept as they are', () => {
    expect(linkHandUrl('https://clicktooling.com', 'abcDEF_-0123456789xy')).toBe('https://my.clickplumbing.com/ph/abcDEF_-0123456789xy')
    expect(linkHandUrl('https://clicktooling.com/', 'abcDEF_-0123456789xy')).toBe('https://my.clickplumbing.com/ph/abcDEF_-0123456789xy')
  })

  it('a dev server or a preview hands out its own page, so the link opens where it was made', () => {
    expect(linkHandUrl('http://localhost:5173', 'abcDEF_-0123456789xy')).toBe('http://localhost:5173/ph/abcDEF_-0123456789xy')
    expect(linkHandUrl('https://example.test/', 'abcDEF_-0123456789xy')).toBe('https://example.test/ph/abcDEF_-0123456789xy')
  })
})

describe('what a link carries', () => {
  it('takes each photo once, ten at most, and says what was left out', () => {
    expect(linkSet(['a', 'b', 'a', ''])).toEqual({ ids: ['a', 'b'], heldOver: 0 })
    const twelve = Array.from({ length: 12 }, (_, i) => `p${i}`)
    expect(linkSet(twelve)).toEqual({ ids: twelve.slice(0, 10), heldOver: 2 })
    expect(linkHeldWords(2)).toEqual(['2 more photos are left out. One link carries 10 at most.'])
    expect(linkHeldWords(1)).toEqual(['1 more photo is left out. One link carries 10 at most.'])
    expect(linkHeldWords(0)).toEqual([])
  })

  it('writes the hash and never the link', () => {
    expect(linkRow({ tokenHash: 'ab12', jobId: 'j1', photoIds: ['p1'], userId: 'u1' })).toEqual({ token_hash: 'ab12', job_id: 'j1', photo_ids: ['p1'], made_by: 'u1' })
  })
})

describe('the presses', () => {
  it('the first names the act and its count, and is dead while it runs, with nothing ready and while it is held', () => {
    expect(linkMakePress({ ready: 2, busy: false, held: false })).toEqual({ label: 'Make a link to 2 photos', dead: false })
    expect(linkMakePress({ ready: 1, busy: false, held: false })).toEqual({ label: 'Make a link to 1 photo', dead: false })
    expect(linkMakePress({ ready: 2, busy: true, held: false })).toEqual({ label: 'Making the link…', dead: true })
    expect(linkMakePress({ ready: 0, busy: false, held: false }).dead).toBe(true)
    expect(linkMakePress({ ready: 2, busy: false, held: true }).dead).toBe(true)
  })

  it('the second shares on a phone and copies at a desk', () => {
    expect(linkHandPress('share')).toBe('Share the link')
    expect(linkHandPress('download')).toBe('Copy the link')
  })
})

describe('the words that travel and the words that stay', () => {
  it('the text names the job and the count, then the link, and no address', () => {
    expect(linkShareText({ jobLabel: 'ZZ Test Job', count: 2, url: 'https://example.test/ph/abc' })).toBe('ZZ Test Job: 2 photos. https://example.test/ph/abc')
    expect(linkShareText({ jobLabel: ' ', count: 1, url: 'https://example.test/ph/abc' })).toBe('1 photo. https://example.test/ph/abc')
  })

  it('the job’s thread says a link was made and to which photos, never the link', () => {
    expect(linkThreadLine([{ description: 'Cleanout by the back fence.' }, { description: null }, { description: 'Main shutoff' }])).toBe('Made a link to 3 photos: Cleanout by the back fence; Main shutoff')
    expect(linkThreadLine([{ description: '' }])).toBe('Made a link to 1 photo')
    expect(linkThreadLine([])).toBe('')
    expect(linkCutThreadLine(2)).toBe('Turned off a link to 2 photos')
  })
})

describe('Shared from this job', () => {
  it('a link opens until its last day, and one turned off stays off', () => {
    expect(linkState(row(), NOW)).toBe('live')
    expect(linkState(row({ ends_at: '2026-12-08T17:59:59Z' }), NOW)).toBe('ended')
    expect(linkState(row({ cut_at: '2026-12-08T17:30:00Z' }), NOW)).toBe('cut')
    expect(linkState(row({ ends_at: 'not a day' }), NOW)).toBe('ended')
  })

  it('a row says how many photos, how often it was opened, and offers the off press only while it opens', () => {
    expect(linkLine(row(), NOW)).toEqual({ id: 'l1', state: 'live', photos: 2, madeDay: 'Dec 8', opened: 'Not opened yet', stateWords: '', canCut: true })
    expect(linkLine(row({ opens: 1 }), NOW).opened).toBe('Opened 1 time')
    expect(linkLine(row({ opens: 3, cut_at: '2026-12-08T17:30:00Z' }), NOW)).toMatchObject({ opened: 'Opened 3 times', stateWords: 'Turned off', canCut: false })
    expect(linkLine(row({ ends_at: '2026-12-01T00:00:00Z' }), NOW)).toMatchObject({ stateWords: 'Ended', canCut: false })
  })

  it('lists the links that still open first, each group newest first', () => {
    const lines = linkLines(
      [
        row({ id: 'old-live', made_at: '2026-12-01T10:00:00Z' }),
        row({ id: 'cut', made_at: '2026-12-08T16:00:00Z', cut_at: '2026-12-08T16:30:00Z' }),
        row({ id: 'new-live', made_at: '2026-12-08T17:00:00Z' }),
        row({ id: 'ended', made_at: '2026-11-01T10:00:00Z', ends_at: '2026-12-01T10:00:00Z' }),
      ],
      NOW,
    )
    expect(lines.map((l) => l.id)).toEqual(['new-live', 'old-live', 'cut', 'ended'])
  })
})
