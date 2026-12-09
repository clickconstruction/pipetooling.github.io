/**
 * A job photo on an email (punch list #501, step 6b): the file source `jobPhoto`, as `messages-email` takes it from
 * the Job photos window's send. Its `ref` is the photo's `job_photo_notes` id, and the function reads the picture
 * where the row says it is, so a photo added a moment ago goes with no second copy in Drive.
 *
 * The rules, in the order the function holds them (`messages-email/files.ts`, `readFiles`):
 * 1. The email is tied to a Pipeline job (`jobPhotoTieJob`): a job photo belongs to one, never to a bid or a GC project.
 * 2. That job's site is not kept secret (`jobPhotoSiteRefusal`, punch list #439). A read that failed closes the door.
 * 3. The row is there and is that job's own (`jobPhotoWhere`). A photo of another job answers as one that is not
 *    there, so a guessed id says nothing.
 * 4. The row was added to the job (`added_at`): a window closed without the press left a row nobody added.
 * 5. The picture is kept somewhere: in the bucket `job-photo-notes` under the row's own name, or, once the sweep has
 *    filed it and let that copy go, in Drive by the row's `drive_file_id`.
 * 6. What was read is a picture, by its first bytes, and no bigger than one file on an email (`jobPhotoBytes`).
 *
 * It goes under the name the ask carries, the share's plain name, never the Drive file's, which carries the taker's.
 * Nothing is put into Drive.
 *
 * The other sources stay in `messagesEmailFiles.ts`, which three more functions bundle. This file is
 * `messages-email`'s alone, so only that function deploys for it. Pure: the app's tests import it as the function does.
 */
import { EMAIL_FILES_MAX, EMAIL_FILE_LIMIT_BYTES, parseEmailFiles, type EmailFileAsk } from './messagesEmailFiles.ts'

export const JOB_PHOTO_SOURCE = 'jobPhoto'

/** The private bucket a job photo waits in until the sweep files it (`20261102171500_job_photo_notes.sql`). */
export const JOB_PHOTO_BUCKET = 'job-photo-notes'

/** What the function reads of a photo's row. */
export const JOB_PHOTO_ROW_COLUMNS = 'id, job_id, added_at, storage_path, drive_file_id'

/** A job photo the app asked to send: its row's id, how it goes, and the plain name it goes under. Never bytes. */
export type JobPhotoAsk = Omit<EmailFileAsk, 'source'> & { source: typeof JOB_PHOTO_SOURCE }

/** A file on an email: one of the first six sources, or a job photo. */
export type EmailAsk = EmailFileAsk | JobPhotoAsk

/** A refusal in words, as the send window shows it (`files.ts`'s `FileRefusal`). */
export interface JobPhotoRefusal {
  ok: false
  error: string
  words: string
  status: number
}

const refusal = (error: string, words: string, status: number): JobPhotoRefusal => ({ ok: false, error, words, status })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DRIVE_ID = /^[A-Za-z0-9_-]{10,200}$/

const isJobPhoto = (item: unknown): boolean => !!item && typeof item === 'object' && (item as { source?: unknown }).source === JOB_PHOTO_SOURCE

/** One job photo ask read, or null. It goes as the file or the picture, never as a link, and carries no bytes. */
function jobPhotoAsk(item: unknown): JobPhotoAsk | null {
  const o = item as Record<string, unknown>
  const key = typeof o.key === 'string' ? o.key.trim() : ''
  const ref = typeof o.ref === 'string' ? o.ref.trim() : ''
  const name = typeof o.name === 'string' ? o.name.trim() : ''
  const way = o.way === 'file' || o.way === 'picture' ? o.way : null
  if (!key || key.length > 300 || !UUID.test(ref) || !name || name.length > 300 || !way) return null
  // Its row says where the picture is: a page, a path or bytes on the ask are not a job photo's.
  if (o.page != null || o.path != null || o.base64 != null) return null
  return { key, source: JOB_PHOTO_SOURCE, ref, path: null, name, mime: '', way, page: null, base64: null, landing: null }
}

/**
 * The files the app asked to send, job photos among them, or null when the list is not one the function takes. The
 * other sources are read by `parseEmailFiles` as before. One ask that does not fit, a key used twice or a list too
 * long makes the whole list null, so a send never goes with part of it.
 */
export function parseEmailAsks(raw: unknown): EmailAsk[] | null {
  if (raw == null) return []
  if (!Array.isArray(raw) || raw.length > EMAIL_FILES_MAX) return null
  const others = parseEmailFiles(raw.filter((item) => !isJobPhoto(item)))
  if (!others) return null
  const out: EmailAsk[] = []
  const keys = new Set<string>()
  let next = 0
  for (const item of raw) {
    const ask: EmailAsk | null = isJobPhoto(item) ? jobPhotoAsk(item) : (others[next++] ?? null)
    if (!ask || keys.has(ask.key)) return null
    keys.add(ask.key)
    out.push(ask)
  }
  return out
}

/** What a message is tied to, as the function holds it (`driveLink.ts`'s `JobRef`). */
export type JobPhotoTie = { bid_id: string } | { project_id: string } | { jobs_ledger_id: string }

/** The Pipeline job the email is tied to, or null. A job photo is a Pipeline job's, so no other tie carries one. */
export function jobPhotoTieJob(job: JobPhotoTie | null): string | null {
  return job && 'jobs_ledger_id' in job ? job.jobs_ledger_id : null
}

/** No Pipeline job on the email: said before any row is read. */
export const JOB_PHOTO_NO_JOB = refusal('noJob', 'Tie the email to the photos’ job first, so they can be read.', 409)

/** The Job photos window's own words for a secret site (`JOB_PHOTO_LINK_SECRET_WORDS`), held equal by the test. */
export const JOB_PHOTO_SECRET_WORDS = 'This job’s site is kept secret, so its photos do not leave by a link or a share.'

/**
 * Whether the job's site holds its photos in: `job_site_secret_core` answered as the service role. Only a clear *not
 * secret* lets a photo go. A read that failed, or answered nothing, closes the door, as `photo-share`'s does.
 */
export function jobPhotoSiteRefusal(read: { data: unknown; failed: boolean }): JobPhotoRefusal | null {
  if (read.failed || (read.data !== true && read.data !== false)) return refusal('siteUnread', 'This job’s site could not be checked, so its photos did not go. Try again.', 503)
  return read.data ? refusal('secretSite', JOB_PHOTO_SECRET_WORDS, 403) : null
}

/** A photo's row, as the function reads it (`JOB_PHOTO_ROW_COLUMNS`). */
export interface JobPhotoRow {
  id: string
  job_id: string
  added_at: string | null
  storage_path: string | null
  drive_file_id: string | null
}

/**
 * The row's own object in the bucket, or null. The window names it `<job>/<photo id>.jpg` (`jobPhotoNotePath`), so a
 * path that does not end in the row's own id is not read. The job in the path is not held to the row's: combining two
 * jobs moves the row and leaves the object where it was.
 */
export function jobPhotoBucketPath(row: Pick<JobPhotoRow, 'id' | 'storage_path'>): string | null {
  const path = row.storage_path ?? ''
  const at = path.indexOf('/')
  if (at <= 0 || path.length > 300) return null
  return UUID.test(path.slice(0, at)) && path.slice(at + 1).toLowerCase() === `${row.id.toLowerCase()}.jpg` ? path : null
}

/**
 * Where a photo's picture is read, or why it does not go. `jobId` is the Pipeline job the email is tied to. The
 * bucket is read first; Drive is where the same photo is once the sweep has filed it.
 */
export function jobPhotoWhere(row: JobPhotoRow | null, jobId: string, name: string): { ok: true; bucketPath: string | null; driveFileId: string | null } | JobPhotoRefusal {
  if (!row || row.job_id !== jobId) return refusal('notFound', `${name} is not a photo of this job.`, 404)
  if (!row.added_at) return refusal('notAdded', `${name} was never added to the job, so it cannot go.`, 409)
  const bucketPath = jobPhotoBucketPath(row)
  const driveFileId = row.drive_file_id && DRIVE_ID.test(row.drive_file_id) ? row.drive_file_id : null
  if (!bucketPath && !driveFileId) return refusal('noPicture', `${name} has no picture kept, so it cannot go.`, 422)
  return { ok: true, bucketPath, driveFileId }
}

/** The pictures the bucket takes (`allowed_mime_types`). */
export type JobPhotoMime = 'image/jpeg' | 'image/png' | 'image/webp'

const starts = (bytes: Uint8Array, at: number, sign: readonly number[]): boolean => sign.every((b, i) => bytes[at + i] === b)

/** What the bytes are, by how they begin: a JPEG, a PNG or a WebP, or null. Never by a name or a label. */
export function pictureTypeOf(bytes: Uint8Array): JobPhotoMime | null {
  if (starts(bytes, 0, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (starts(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (starts(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, 8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp'
  return null
}

/**
 * What was read, held to an email's limits: there, a picture, and no bigger than one file on an email. `read` is the
 * bytes, `tooBig` when the read stopped at the limit, or null when neither place handed it over. The files together
 * are held by `carryRefusal`, with every other file.
 */
export function jobPhotoBytes(read: Uint8Array | 'tooBig' | null, name: string): { ok: true; bytes: Uint8Array; mime: JobPhotoMime } | JobPhotoRefusal {
  if (read === 'tooBig' || (read && read.length > EMAIL_FILE_LIMIT_BYTES)) return refusal('overFile', `${name} is over the email limit of 10 MB, so it cannot go on an email.`, 413)
  if (!read || read.length === 0) return refusal('notRead', `Our copy of ${name} did not read, so nothing went. Try again.`, 500)
  const mime = pictureTypeOf(read)
  if (!mime) return refusal('notPicture', `${name} is not a picture, so it cannot go.`, 415)
  return { ok: true, bytes: read, mime }
}
