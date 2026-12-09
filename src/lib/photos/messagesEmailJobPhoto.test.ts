import { describe, expect, it } from 'vitest'
import { EMAIL_FILES_MAX, EMAIL_FILE_LIMIT_BYTES, parseEmailFiles } from '../../../supabase/functions/_shared/messagesEmailFiles'
import {
  JOB_PHOTO_BUCKET,
  JOB_PHOTO_NO_JOB,
  JOB_PHOTO_ROW_COLUMNS,
  JOB_PHOTO_SECRET_WORDS,
  jobPhotoBucketPath,
  jobPhotoBytes,
  jobPhotoSiteRefusal,
  jobPhotoTieJob,
  jobPhotoWhere,
  parseEmailAsks,
  pictureTypeOf,
  type JobPhotoRow,
} from '../../../supabase/functions/_shared/messagesEmailJobPhoto'
import { JOB_PHOTO_LINK_SECRET_WORDS } from './jobPhotoLink'
import { JOB_PHOTO_NOTES_BUCKET, jobPhotoNotePath } from './jobPhotoNotes'

/**
 * A job photo on an email as `messages-email` takes it (punch list #501, step 6b, `_shared/messagesEmailJobPhoto.ts`):
 * what the function reads, what it refuses and why, in the order it checks. Every job, photo and name is made up.
 */

const JOB = '5d0e7a3c-91b2-4f6e-8a47-2c3b4d5e6f70'
const OTHER_JOB = '9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
const PHOTO = '1a2b3c4d-0001-4a1b-8c2d-000000000001'
const PHOTO2 = '1a2b3c4d-0002-4a1b-8c2d-000000000002'
const NAME = 'zz-test-job-2417-photo-1.jpg'

const ask = (over: Record<string, unknown> = {}) => ({ key: `jobphoto:${PHOTO}`, source: 'jobPhoto', ref: PHOTO, path: null, name: NAME, mime: '', way: 'file', page: null, ...over })
const drive = { key: 'drive:addendum', source: 'drive', ref: 'drvAddendum2000', name: 'Addendum 2.pdf', mime: 'application/pdf', way: 'file' }
const row = (over: Partial<JobPhotoRow> = {}): JobPhotoRow => ({ id: PHOTO, job_id: JOB, added_at: '2026-12-09T15:04:00.000Z', storage_path: `${JOB}/${PHOTO}.jpg`, drive_file_id: null, ...over })

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1])
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50])
const PDF = new TextEncoder().encode('%PDF-1.4\n%made up\n')

describe('the ask', () => {
  it('reads a job photo by its row’s id, as the file or the picture, with no bytes and no place in Drive', () => {
    expect(parseEmailAsks([ask()])).toEqual([{ key: `jobphoto:${PHOTO}`, source: 'jobPhoto', ref: PHOTO, path: null, name: NAME, mime: '', way: 'file', page: null, base64: null, landing: null }])
    expect(parseEmailAsks([ask({ way: 'picture' })])?.[0]?.way).toBe('picture')
  })

  it('refuses one as a link, with a page, a path or bytes, with a ref that is not an id, or with no name', () => {
    const bad = [
      ask({ way: 'link' }),
      ask({ way: 'link', page: 'plans' }),
      ask({ page: 'plans' }),
      ask({ path: `${JOB}/${PHOTO}.jpg` }),
      ask({ base64: '/9j/4AAQ' }),
      ask({ ref: 'p1' }),
      ask({ ref: `../${PHOTO}` }),
      ask({ ref: undefined }),
      ask({ name: '  ' }),
      ask({ name: 'x'.repeat(301) }),
      ask({ key: '' }),
      ask({ way: 'fax' }),
    ]
    for (const b of bad) expect(parseEmailAsks([b]), JSON.stringify(b)).toBeNull()
  })

  it('reads job photos beside the other sources in the order sent, and refuses the whole list for one bad file', () => {
    const second = ask({ key: `jobphoto:${PHOTO2}`, ref: PHOTO2, name: 'zz-test-job-2417-photo-2.jpg' })
    expect(parseEmailAsks([ask(), drive, second])?.map((a) => [a.source, a.ref])).toEqual([
      ['jobPhoto', PHOTO],
      ['drive', 'drvAddendum2000'],
      ['jobPhoto', PHOTO2],
    ])
    expect(parseEmailAsks([ask(), { ...drive, ref: 'short' }])).toBeNull()
    expect(parseEmailAsks([drive, ask({ ref: 'p1' })])).toBeNull()
    // One key twice, across the two kinds too.
    expect(parseEmailAsks([ask(), ask()])).toBeNull()
    expect(parseEmailAsks([{ ...drive, key: `jobphoto:${PHOTO}` }, ask()])).toBeNull()
    expect(parseEmailAsks(Array.from({ length: EMAIL_FILES_MAX + 1 }, (_, i) => ask({ key: `k${i}` })))).toBeNull()
    expect(parseEmailAsks(Array.from({ length: EMAIL_FILES_MAX }, (_, i) => ask({ key: `k${i}` })))).toHaveLength(EMAIL_FILES_MAX)
  })

  it('reads every other list exactly as the first reader does', () => {
    expect(parseEmailAsks(undefined)).toEqual([])
    expect(parseEmailAsks(null)).toEqual([])
    expect(parseEmailAsks('files')).toBeNull()
    expect(parseEmailAsks([drive])).toEqual(parseEmailFiles([drive]))
    expect(parseEmailAsks([drive, drive])).toBeNull()
    expect(parseEmailAsks([{ ...drive, source: 'email' }])).toBeNull()
  })

  it('is not a source the first reader knows, so the function as it ran before this refuses it whole', () => {
    expect(parseEmailFiles([ask()])).toBeNull()
    expect(parseEmailFiles([drive, ask()])).toBeNull()
  })
})

describe('the job the email is tied to', () => {
  it('is a Pipeline job: a bid, a GC project or no job carries no job photo', () => {
    expect(jobPhotoTieJob({ jobs_ledger_id: JOB })).toBe(JOB)
    expect(jobPhotoTieJob({ bid_id: JOB })).toBeNull()
    expect(jobPhotoTieJob({ project_id: JOB })).toBeNull()
    expect(jobPhotoTieJob(null)).toBeNull()
    expect(JOB_PHOTO_NO_JOB).toEqual({ ok: false, error: 'noJob', words: 'Tie the email to the photos’ job first, so they can be read.', status: 409 })
  })
})

describe('a secret site', () => {
  it('refuses in the Job photos window’s own words', () => {
    expect(JOB_PHOTO_SECRET_WORDS).toBe(JOB_PHOTO_LINK_SECRET_WORDS)
    expect(jobPhotoSiteRefusal({ data: true, failed: false })).toEqual({ ok: false, error: 'secretSite', words: JOB_PHOTO_LINK_SECRET_WORDS, status: 403 })
  })

  it('lets a photo go only on a clear not secret: a read that failed or answered nothing closes the door', () => {
    expect(jobPhotoSiteRefusal({ data: false, failed: false })).toBeNull()
    for (const read of [{ data: null, failed: false }, { data: undefined, failed: false }, { data: 'false', failed: false }, { data: false, failed: true }, { data: null, failed: true }]) {
      expect(jobPhotoSiteRefusal(read), JSON.stringify(read)).toEqual({ ok: false, error: 'siteUnread', words: 'This job’s site could not be checked, so its photos did not go. Try again.', status: 503 })
    }
  })
})

describe('the photo’s row', () => {
  it('reads a photo added a moment ago from its own bucket', () => {
    expect(jobPhotoWhere(row(), JOB, NAME)).toEqual({ ok: true, bucketPath: `${JOB}/${PHOTO}.jpg`, driveFileId: null })
  })

  it('answers a photo of another job as one that is not there, so a guessed id says nothing', () => {
    const missing = jobPhotoWhere(null, JOB, NAME)
    expect(missing).toEqual({ ok: false, error: 'notFound', words: `${NAME} is not a photo of this job.`, status: 404 })
    expect(jobPhotoWhere(row({ job_id: OTHER_JOB }), JOB, NAME)).toEqual(missing)
    // Even one that is filed and added: the job is checked first.
    expect(jobPhotoWhere(row({ job_id: OTHER_JOB, drive_file_id: '1DriveFileOfPhotoAbCdEf' }), JOB, NAME)).toEqual(missing)
  })

  it('refuses a row nobody added: a window closed without the press', () => {
    expect(jobPhotoWhere(row({ added_at: null }), JOB, NAME)).toEqual({ ok: false, error: 'notAdded', words: `${NAME} was never added to the job, so it cannot go.`, status: 409 })
  })

  it('refuses a row with no picture kept in the bucket or in Drive', () => {
    const none = { ok: false, error: 'noPicture', words: `${NAME} has no picture kept, so it cannot go.`, status: 422 }
    expect(jobPhotoWhere(row({ storage_path: null }), JOB, NAME)).toEqual(none)
    expect(jobPhotoWhere(row({ storage_path: '' }), JOB, NAME)).toEqual(none)
    // A Drive id that is not one is not read.
    expect(jobPhotoWhere(row({ storage_path: null, drive_file_id: '../x' }), JOB, NAME)).toEqual(none)
  })

  it('reads a filed photo from Drive by the row’s own id once the bucket copy is gone, and both while the path stays on the row', () => {
    expect(jobPhotoWhere(row({ storage_path: null, drive_file_id: '1DriveFileOfPhotoAbCdEf' }), JOB, NAME)).toEqual({ ok: true, bucketPath: null, driveFileId: '1DriveFileOfPhotoAbCdEf' })
    expect(jobPhotoWhere(row({ drive_file_id: '1DriveFileOfPhotoAbCdEf' }), JOB, NAME)).toEqual({ ok: true, bucketPath: `${JOB}/${PHOTO}.jpg`, driveFileId: '1DriveFileOfPhotoAbCdEf' })
  })

  it('reads only the row’s own object in the bucket, named as the window names it', () => {
    expect(JOB_PHOTO_BUCKET).toBe(JOB_PHOTO_NOTES_BUCKET)
    expect(jobPhotoBucketPath({ id: PHOTO, storage_path: jobPhotoNotePath(JOB, PHOTO) })).toBe(`${JOB}/${PHOTO}.jpg`)
    // Two jobs combined: the row moved and the object stayed under the old job. It is still the row's own.
    expect(jobPhotoBucketPath({ id: PHOTO, storage_path: jobPhotoNotePath(OTHER_JOB, PHOTO) })).toBe(`${OTHER_JOB}/${PHOTO}.jpg`)
    // Another photo's object, a path that climbs, one with no folder, and one outside a job's folder are not read.
    for (const path of [jobPhotoNotePath(JOB, PHOTO2), `${JOB}/../${OTHER_JOB}/${PHOTO}.jpg`, `${PHOTO}.jpg`, `/${JOB}/${PHOTO}.jpg`, `out/${PHOTO}.jpg`, `${JOB}/${PHOTO}.png`, null]) {
      expect(jobPhotoBucketPath({ id: PHOTO, storage_path: path }), String(path)).toBeNull()
    }
    expect(jobPhotoWhere(row({ storage_path: jobPhotoNotePath(JOB, PHOTO2) }), JOB, NAME)).toMatchObject({ ok: false, error: 'noPicture' })
  })

  it('asks the row for what the rules read', () => {
    expect(JOB_PHOTO_ROW_COLUMNS.split(', ').sort()).toEqual(Object.keys(row()).sort())
  })
})

describe('what was read', () => {
  it('is a JPEG, a PNG or a WebP by its first bytes, whatever its name says', () => {
    expect(pictureTypeOf(JPEG)).toBe('image/jpeg')
    expect(pictureTypeOf(PNG)).toBe('image/png')
    expect(pictureTypeOf(WEBP)).toBe('image/webp')
    expect(pictureTypeOf(PDF)).toBeNull()
    expect(pictureTypeOf(new Uint8Array(0))).toBeNull()
    // RIFF alone is not a picture: a WAV begins the same way.
    expect(pictureTypeOf(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]))).toBeNull()
  })

  it('goes as the picture it is', () => {
    expect(jobPhotoBytes(JPEG, NAME)).toEqual({ ok: true, bytes: JPEG, mime: 'image/jpeg' })
    expect(jobPhotoBytes(WEBP, NAME)).toMatchObject({ ok: true, mime: 'image/webp' })
  })

  it('refuses what is not a picture, what did not read and what is over one file’s limit', () => {
    expect(jobPhotoBytes(PDF, NAME)).toEqual({ ok: false, error: 'notPicture', words: `${NAME} is not a picture, so it cannot go.`, status: 415 })
    const notRead = { ok: false, error: 'notRead', words: `Our copy of ${NAME} did not read, so nothing went. Try again.`, status: 500 }
    expect(jobPhotoBytes(null, NAME)).toEqual(notRead)
    expect(jobPhotoBytes(new Uint8Array(0), NAME)).toEqual(notRead)
    const over = { ok: false, error: 'overFile', words: `${NAME} is over the email limit of 10 MB, so it cannot go on an email.`, status: 413 }
    expect(jobPhotoBytes('tooBig', NAME)).toEqual(over)
    const big = new Uint8Array(EMAIL_FILE_LIMIT_BYTES + 1)
    big.set(JPEG)
    expect(jobPhotoBytes(big, NAME)).toEqual(over)
    const fits = new Uint8Array(EMAIL_FILE_LIMIT_BYTES)
    fits.set(JPEG)
    expect(jobPhotoBytes(fits, NAME)).toMatchObject({ ok: true })
  })
})
