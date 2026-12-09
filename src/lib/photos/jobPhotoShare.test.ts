import { describe, expect, it } from 'vitest'
import { JOB_PHOTO_SHARE_MAX, addedLineHead, shareFileName, shareHeldWords, sharePress, shareSet, shareText, shareWayWords, sharedDoneWords, sharedThreadLine, type AddedShot } from './jobPhotoShare'

const shot = (id: string, description = '', shrunk = true): AddedShot => ({ id, description, shrunk })

describe('sharing the photos just added (punch list #501)', () => {
  it('the press acts on what is clean and holds the rest with the reason', () => {
    const set = shareSet([shot('a'), shot('b', '', false), shot('c')])
    expect(set.ready.map((s) => s.id)).toEqual(['a', 'c'])
    expect(set.heldRaw).toBe(1)
    expect(shareHeldWords(set)).toEqual(['1 photo is left out. The phone could not shrink it, so it may carry where it was taken.'])
  })

  it('no more than the cap go at once, and the line says where the others are', () => {
    const many = Array.from({ length: JOB_PHOTO_SHARE_MAX + 2 }, (_, i) => shot(`s${i}`))
    const set = shareSet(many)
    expect(set.ready).toHaveLength(JOB_PHOTO_SHARE_MAX)
    expect(set.heldOver).toBe(2)
    expect(shareHeldWords(set)).toEqual(['10 go at once. The other 2 are on the job.'])
    expect(shareHeldWords(shareSet([shot('a')]))).toEqual([])
  })

  it('the press names its act with its count, by the way the device has', () => {
    expect(sharePress({ ready: 2, way: 'share', busy: false })).toEqual({ label: 'Share 2 photos', dead: false })
    expect(sharePress({ ready: 1, way: 'download', busy: false })).toEqual({ label: 'Download 1 photo', dead: false })
    expect(sharePress({ ready: 0, way: 'share', busy: false })).toEqual({ label: 'Share photos', dead: true })
    expect(sharePress({ ready: 2, way: 'share', busy: true })).toEqual({ label: 'Sharing…', dead: true })
    expect(shareWayWords('share')).toContain('as pictures')
    expect(shareWayWords('download')).toContain('Downloads')
  })

  it('the head keeps the toast’s words', () => {
    expect(addedLineHead(1)).toBe('1 photo added to the job')
    expect(addedLineHead(2)).toBe('2 photos added to the job')
  })

  it('the words that travel are the job’s name and each photo’s own words, as sentences', () => {
    expect(shareText({ jobLabel: 'ZZ Test Job', shots: [shot('a', 'Cleanout by the back fence.'), shot('b', ' Main shutoff '), shot('c')] })).toBe('ZZ Test Job: Cleanout by the back fence. Main shutoff.')
    expect(shareText({ jobLabel: 'ZZ Test Job', shots: [shot('a'), shot('b')] })).toBe('ZZ Test Job: 2 photos')
    expect(shareText({ jobLabel: ' ', shots: [shot('a')] })).toBe('Job photos: 1 photo')
  })

  it('a shared file is named by the job and its place, never by a person', () => {
    expect(shareFileName('ZZ Test Job #2417', 0, 2)).toBe('zz-test-job-2417-photo-1.jpg')
    expect(shareFileName('ZZ Test Job', 0, 1)).toBe('zz-test-job-photo.jpg')
    expect(shareFileName('···', 1, 3)).toBe('job-photo-2.jpg')
  })

  it('the job’s thread reads what left and by which way', () => {
    expect(sharedThreadLine('share', [shot('a', 'Cleanout'), shot('b', 'Shutoff')])).toBe('Shared 2 photos from the phone: Cleanout; Shutoff')
    expect(sharedThreadLine('download', [shot('a')])).toBe('Downloaded 1 photo')
    expect(sharedThreadLine('share', [])).toBe('')
    expect(sharedDoneWords('share', 2)).toBe('2 photos handed to your phone. The job’s activity says so.')
    expect(sharedDoneWords('download', 1)).toBe('1 photo is in Downloads. The job’s activity says so.')
  })
})
