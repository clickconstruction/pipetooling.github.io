import { describe, expect, it } from 'vitest'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import { photoSharePath, photoShareRequestUrl, photoShareTokenShape, photoShareView, readPhotoShareAnswer } from './photoSharePage'
import { PHOTO_SHARE_MAX, isUuid, photoShareAnswer, photoShareFileName, photoShareNotesInOrder, photoShareOff, photoShareStreamUrl, photoShareToken, photoShareTokenShape as edgeTokenShape, type PhotoShareNote, type PhotoShareRow } from '../../../supabase/functions/_shared/photoShare'

const row: PhotoShareRow = { id: 'r1', job_id: 'j1', photo_ids: ['a', 'b', 'c'], made_at: '2026-12-08T20:16:00.000Z', ends_at: '2027-01-07T20:16:00.000Z', cut_at: null }
const note = (id: string, over: Partial<PhotoShareNote> = {}): PhotoShareNote => ({ id, description: `${id} words`, storage_path: `j1/${id}.jpg`, drive_file_id: null, ...over })
const now = new Date('2026-12-09T00:00:00.000Z')

describe('a link to a few of a job’s photos (punch list #501)', () => {
  it('a link opens until it is turned off, it ends, or its site is under secrecy', () => {
    expect(photoShareOff(row, now, false)).toBeNull()
    expect(photoShareOff(null, now, false)).toBe('unknown')
    expect(photoShareOff({ ...row, cut_at: '2026-12-08T21:00:00.000Z' }, now, false)).toBe('cut')
    expect(photoShareOff(row, new Date('2027-01-07T20:16:00.000Z'), false)).toBe('ended')
    expect(photoShareOff(row, now, true)).toBe('cut')
  })

  it('the photos come in the link’s own order, a deleted one and one with no bytes skipped', () => {
    const notes = [note('c'), note('a'), note('b', { storage_path: null })]
    expect(photoShareNotesInOrder(row.photo_ids, notes).map((n) => n.id)).toEqual(['a', 'c'])
    expect(photoShareNotesInOrder(['a', 'gone'], [note('a', { storage_path: null, drive_file_id: 'drive-1' })]).map((n) => n.id)).toEqual(['a'])
  })

  it('the answer carries the job’s name and each photo’s words, and nothing of the address or the taker', () => {
    const answer = photoShareAnswer({ row, jobName: ' ZZ Test Job ', notes: [note('a'), note('b', { description: null }), note('c')], supabaseUrl: 'https://x.supabase.co/', token: 'tok_tok_tok_tok_tok_12' })
    expect(answer).toEqual({
      kind: 'photos',
      job: 'ZZ Test Job',
      sentAt: row.made_at,
      endsAt: row.ends_at,
      photos: [
        { id: 'a', words: 'a words', url: 'https://x.supabase.co/functions/v1/photo-share?t=tok_tok_tok_tok_tok_12&p=a' },
        { id: 'b', words: '', url: 'https://x.supabase.co/functions/v1/photo-share?t=tok_tok_tok_tok_tok_12&p=b' },
        { id: 'c', words: 'c words', url: 'https://x.supabase.co/functions/v1/photo-share?t=tok_tok_tok_tok_tok_12&p=c' },
      ],
    })
    expect(Object.keys(answer)).toEqual(['kind', 'job', 'sentAt', 'endsAt', 'photos'])
    expect(photoShareAnswer({ row, jobName: null, notes: [], supabaseUrl: 'https://x.supabase.co', token: 't' })).toEqual({ kind: 'off', why: 'unknown' })
  })

  it('a token is base64url of sixteen bytes, and the page and the function hold the same shape', () => {
    const token = photoShareToken(new Uint8Array(16).fill(255))
    expect(token).toBe('_____________________w')
    expect(edgeTokenShape(token)).toBe(true)
    expect(photoShareTokenShape(token)).toBe(true)
    expect(photoShareTokenShape('short')).toBe(false)
    expect(edgeTokenShape('has space in it here ok')).toBe(false)
    expect(isUuid('3f2b6c1e-0d4a-4c8e-9b7a-1a2b3c4d5e6f')).toBe(true)
    expect(isUuid('a')).toBe(false)
    expect(PHOTO_SHARE_MAX).toBe(10)
    expect(photoShareFileName(0)).toBe('photo-1.jpg')
    expect(photoShareStreamUrl('https://x.supabase.co', 'a b', 'p')).toBe('https://x.supabase.co/functions/v1/photo-share?t=a%20b&p=p')
  })

  it('the page’s addresses', () => {
    expect(photoSharePath('abc')).toBe('/ph/abc')
    expect(photoShareRequestUrl('https://x.supabase.co/', 'abc', false)).toBe('https://x.supabase.co/functions/v1/photo-share?t=abc')
    expect(photoShareRequestUrl('https://x.supabase.co', 'abc', true)).toBe('https://x.supabase.co/functions/v1/photo-share?t=abc&preview=1')
  })

  it('an answer is checked on read: a picture off https is dropped, and an answer with none left is not one', () => {
    const good = { kind: 'photos', job: 'ZZ Test Job', sentAt: row.made_at, endsAt: row.ends_at, photos: [{ id: 'a', words: ' Cleanout ', url: 'https://x.supabase.co/p' }, { id: 'b', words: '', url: 'javascript:alert(1)' }] }
    expect(readPhotoShareAnswer(good)).toEqual({ kind: 'photos', job: 'ZZ Test Job', sentAt: row.made_at, endsAt: row.ends_at, photos: [{ id: 'a', words: 'Cleanout', url: 'https://x.supabase.co/p' }] })
    expect(readPhotoShareAnswer({ ...good, photos: [{ id: 'b', words: '', url: 'http://x/p' }] })).toBeNull()
    expect(readPhotoShareAnswer({ ...good, endsAt: 'soon' })).toBeNull()
    expect(readPhotoShareAnswer({ kind: 'off', why: 'ended' })).toEqual({ kind: 'off', why: 'ended' })
    expect(readPhotoShareAnswer({ kind: 'off', why: 'because' })).toBeNull()
    expect(readPhotoShareAnswer(null)).toBeNull()
  })

  it('the page’s words: the count, the job and the day, each photo’s words, and the day it closes', () => {
    const view = photoShareView(
      { kind: 'photos', job: 'ZZ Test Job', sentAt: row.made_at, endsAt: row.ends_at, photos: [{ id: 'a', words: 'Cleanout by the back fence', url: 'https://x/a' }, { id: 'b', words: '', url: 'https://x/b' }] },
      'en',
      'ZZ Test Plumbing',
      APP_CALENDAR_TZ,
    )
    expect(view).toEqual({
      step: 'photos',
      head: '2 photos',
      sub: 'ZZ Test Job · sent December 8',
      tiles: [
        { id: 'a', url: 'https://x/a', words: 'Cleanout by the back fence', alt: 'Cleanout by the back fence', saveLabel: 'Save: Cleanout by the back fence', fileName: 'photo-1.jpg' },
        { id: 'b', url: 'https://x/b', words: 'Photo 2', alt: 'Photo 2', saveLabel: 'Save: Photo 2', fileName: 'photo-2.jpg' },
      ],
      foot: 'This page closes on January 7.',
      save: 'Save',
    })
  })

  it('a link that opens nothing says so, and a read that failed offers another try', () => {
    expect(photoShareView({ kind: 'off', why: 'cut' }, 'en', 'ZZ Test Plumbing', APP_CALENDAR_TZ)).toEqual({ step: 'off', lines: ['This link was turned off.', 'Ask ZZ Test Plumbing for a new one.'] })
    expect(photoShareView({ kind: 'off', why: 'ended' }, 'en', 'ZZ Test Plumbing', APP_CALENDAR_TZ)).toEqual({ step: 'off', lines: ['This link was turned off.', 'Ask ZZ Test Plumbing for a new one.'] })
    expect(photoShareView({ kind: 'off', why: 'unknown' }, 'en', 'ZZ Test Plumbing', APP_CALENDAR_TZ)).toEqual({ step: 'off', lines: ['This link does not open any photos. Check that it was copied whole.'] })
    expect(photoShareView(null, 'en', 'ZZ Test Plumbing', APP_CALENDAR_TZ)).toEqual({ step: 'failed', lines: ['The photos did not open. Try again in a minute.'], retry: 'Try again' })
  })
})
