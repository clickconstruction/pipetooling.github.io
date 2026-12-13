/**
 * The reads and writes behind a job's photos (punch list #244). The bytes go to the private `job-photo-notes` bucket
 * as `<job_id>/<photo_id>.jpg` and a row in `job_photo_notes` follows; the press writes the words, the stage and
 * `added_at` on each row; a window closed without the press discards its rows and objects; the viewer edits the words
 * later. Browser io, not pure. The table is not in the generated types until the push and the types PR, so the client
 * is cast once here, and a database ahead of the push answers a refusal in words.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { takenPointColumns, type TakenPoint } from '../paintedMap/paintedSpot'
import { databaseErrorFromResult, errorKindOf, formatErrorMessage, type DatabaseErrorKind } from '../../utils/errorHandling'
import { JOB_PHOTO_NOTES_BUCKET, jobPhotoCaption, jobPhotoNotePath, type JobPhotoAddWrite, type JobPhotoNoteRow } from './jobPhotoNotes'
import { UPLOADED_PHOTOS_SELECT, type UploadedPhotoRow } from './uploadedPhotos'
import { supabaseJobPhotosIo, type JobPhotosIo } from './jobPhotosIo'
import { supabaseUploadedPhotosIo, type UploadedPhotosIo } from './uploadedPhotosIo'
import { postJobThreadNoteBody } from '../jobs/postJobThreadNote'
import { bytesAlreadyThere } from './shotTiles'
import { photoTimeFromColumns, type PhotoTimeFrom } from './photoFacts'

const db = supabase as unknown as SupabaseClient

/** Why a shot did not send, with its class: a `network` failure is the phone with no signal. */
export class PhotoSendError extends Error {
  kind: DatabaseErrorKind
  constructor(message: string, kind: DatabaseErrorKind) {
    super(message)
    this.name = 'PhotoSendError'
    this.kind = kind
  }
}

export type SendShotInput = {
  id: string
  jobId: string
  blob: Blob
  byUserId: string
  byName: string
  takenAt: string
  /** Where that time came from (punch list #496): the file's own, or the moment it was added. Left out or null, the row names no column. */
  takenAtFrom?: PhotoTimeFrom | null
  originalBytes: number
  width: number
  height: number
  /** Where the phone was when the shot was taken (punch list #413). Left out or null, the row keeps no point. */
  takenPoint?: TakenPoint | null
  /** A marked copy (punch list #497): the photo it was drawn on. Left out, the row is a photo as taken and never names the column. */
  markedOf?: string | null
}

/** The io a shot-tile host mounts: where the bytes and the row go, and how an unadded shot is taken back. */
export interface ShotIo {
  send: (input: SendShotInput) => Promise<{ storagePath: string }>
  discard: (photos: ReadonlyArray<{ id: string; storagePath: string | null }>) => Promise<void>
}

/**
 * The bytes to the bucket, then the row. Throws with the reason when the phone has no signal or the bucket refuses
 * (over 2 MB, no door to the job); the caller keeps the tile with Retry. The upload is never an upsert: the bucket has
 * no update policy and refuses one onto an object that is there, every try. A resend that finds its own bytes there
 * (the first upload landed and its answer was lost) goes on to the row, an upsert on the shot's id (punch list #338).
 */
export async function sendJobPhotoNote(input: SendShotInput): Promise<{ storagePath: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new PhotoSendError('The phone has no signal.', 'network')
  const storagePath = jobPhotoNotePath(input.jobId, input.id)
  const { error } = await db.storage.from(JOB_PHOTO_NOTES_BUCKET).upload(storagePath, input.blob, { contentType: input.blob.type || 'image/jpeg', upsert: false })
  if (error && !bytesAlreadyThere(error)) throw new PhotoSendError(formatErrorMessage(error, 'The photo did not send.'), errorKindOf(error))
  const { error: rowError } = await db.from('job_photo_notes').upsert(
    {
      id: input.id,
      job_id: input.jobId,
      by_user_id: input.byUserId,
      by_name: input.byName,
      taken_at: input.takenAt,
      bytes: input.blob.size,
      original_bytes: input.originalBytes,
      width: input.width,
      height: input.height,
      storage_path: storagePath,
      ...photoTimeFromColumns(input.takenAtFrom),
      ...takenPointColumns(input.takenPoint),
      ...(input.markedOf ? { marked_of: input.markedOf } : null),
    },
    { onConflict: 'id' },
  )
  if (rowError) {
    // The bytes without a row would wait forever; take them back.
    await db.storage.from(JOB_PHOTO_NOTES_BUCKET).remove([storagePath]).catch(() => undefined)
    throw new PhotoSendError(formatErrorMessage(rowError, 'The photo did not send.'), errorKindOf(rowError))
  }
  return { storagePath }
}

/** A window closed without the press: its sent shots leave the bucket and the table. Best-effort. */
export async function discardJobPhotoNotes(photos: ReadonlyArray<{ id: string; storagePath: string | null }>): Promise<void> {
  const paths = photos.map((p) => p.storagePath).filter((p): p is string => Boolean(p))
  if (paths.length) await db.storage.from(JOB_PHOTO_NOTES_BUCKET).remove(paths).catch(() => undefined)
  const ids = photos.map((p) => p.id)
  if (ids.length) await db.from('job_photo_notes').delete().in('id', ids).is('added_at', null)
}

export const jobPhotoNotesShotIo: ShotIo = { send: sendJobPhotoNote, discard: discardJobPhotoNotes }

/**
 * The press: each sent shot takes its words, its stage, its caption and `added_at`, one update a row, best-effort.
 * `failedIds` names the shots that did not add, so the window keeps their tiles.
 */
export async function addJobPhotoNotes(writes: ReadonlyArray<JobPhotoAddWrite>): Promise<{ added: number; failed: string[]; failedIds: string[] }> {
  let added = 0
  const failed: string[] = []
  const failedIds: string[] = []
  const addedAt = new Date().toISOString()
  for (const w of writes) {
    const { error } = await db
      .from('job_photo_notes')
      .update({ description: w.description, fixture_id: w.fixtureId, stage_name: w.stageName ?? '', caption: w.caption, added_at: addedAt })
      .eq('id', w.id)
    if (error) {
      failed.push(formatErrorMessage(error, 'A photo did not add.'))
      failedIds.push(w.id)
    } else added += 1
  }
  return { added, failed, failedIds }
}

/**
 * A kept press lands (punch list #244, PR 5): the same writes as the press makes online, on the rows not yet added,
 * so a repeat changes nothing and counts once; the first refusal or lost signal throws as the app's `DatabaseError`,
 * for the outbox to class. Answers how many rows took the words this time.
 */
export async function landJobPhotoNotes(writes: ReadonlyArray<JobPhotoAddWrite>): Promise<{ added: number }> {
  let added = 0
  const addedAt = new Date().toISOString()
  for (const w of writes) {
    const { data, error, status } = await db
      .from('job_photo_notes')
      .update({ description: w.description, fixture_id: w.fixtureId, stage_name: w.stageName ?? '', caption: w.caption, added_at: addedAt })
      .eq('id', w.id)
      .is('added_at', null)
      .select('id')
    if (error) throw databaseErrorFromResult(error, 'add photos', status)
    added += ((data ?? []) as unknown[]).length
  }
  return { added }
}

/** The viewer's Edit the words: the description and the caption it names; the sweep renames the Drive file on its next pass. Throws with the reason. */
export async function editJobPhotoNoteWords(id: string, input: { description: string; stageName: string | null }): Promise<void> {
  const { error } = await db
    .from('job_photo_notes')
    .update({ description: input.description, caption: jobPhotoCaption(input) })
    .eq('id', id)
  if (error) throw new Error(formatErrorMessage(error, 'The words did not save.'))
}

export type JobPhotoNoteForGrid = JobPhotoNoteRow & { previewUrl: string | null }

/** A job's added photos, newest first, with a signed URL for each shot still waiting in the bucket. Throws with the reason. */
export async function loadJobPhotoNotes(jobId: string): Promise<JobPhotoNoteForGrid[]> {
  const { data, error } = await db
    .from('job_photo_notes')
    .select('id, job_id, fixture_id, stage_name, description, caption, by_user_id, by_name, taken_at, added_at, bytes, original_bytes, storage_path, drive_file_id, filed_at, fail_why')
    .eq('job_id', jobId)
    .not('added_at', 'is', null)
    .order('taken_at', { ascending: false })
  if (error) throw new Error(formatErrorMessage(error, 'The photos did not read.'))
  const rows = (data ?? []) as JobPhotoNoteRow[]
  const out: JobPhotoNoteForGrid[] = []
  for (const r of rows) {
    let previewUrl: string | null = null
    if (!r.drive_file_id && r.storage_path) {
      const { data: signed } = await db.storage.from(JOB_PHOTO_NOTES_BUCKET).createSignedUrl(r.storage_path, 3600)
      previewUrl = signed?.signedUrl ?? null
    }
    out.push({ ...r, previewUrl })
  }
  return out
}

/** The rows the view holds for one job, every source, newest first, at most `limit`. Throws with the reason. */
export async function loadJobUploadedPhotos(jobId: string, limit = 500): Promise<UploadedPhotoRow[]> {
  const { data, error } = await db.from('uploaded_photos').select(UPLOADED_PHOTOS_SELECT).eq('job_id', jobId).order('taken_at', { ascending: false }).order('id', { ascending: false }).limit(limit)
  if (error) throw new Error(formatErrorMessage(error, 'The photos did not read.'))
  return (data ?? []) as UploadedPhotoRow[]
}

/**
 * The marked copies among a job's added photos, each with the photo it was drawn on: the copy's id to that photo's
 * id (punch list #497, finding 1104 and PR 3). The `uploaded_photos` view carries nothing of the tie, so the window
 * asks for it apart, to say *marked* on those tiles and to offer **See it as taken** on an opened copy. Throws with
 * the reason; the window treats it as an extra and draws the grid without the word.
 */
export async function loadJobMarkedCopies(jobId: string): Promise<Map<string, string>> {
  const { data, error } = await db.from('job_photo_notes').select('id, marked_of').eq('job_id', jobId).not('marked_of', 'is', null).not('added_at', 'is', null)
  if (error) throw new Error(formatErrorMessage(error, 'The marked photos did not read.'))
  return new Map(((data ?? []) as Array<{ id: string; marked_of: string }>).map((r) => [r.id, r.marked_of]))
}

/** How many ids one read asks for: a page of Documents → Photos is 100 rows, and an id is 36 characters of the address. */
const IDS_A_READ = 100

function inReads(ids: ReadonlyArray<string>): string[][] {
  const out: string[][] = []
  for (let i = 0; i < ids.length; i += IDS_A_READ) out.push(ids.slice(i, i + IDS_A_READ))
  return out
}

/**
 * The marked copies among the job photos named, each with the photo it was drawn on (punch list #497, PR 3):
 * `loadJobMarkedCopies` for a list that is not one job's, which is Documents → Photos. Asked by the rows shown, so
 * the read is as wide as the page. Throws with the reason; the page treats it as an extra and draws no chip.
 */
export async function loadMarkedCopiesAmong(ids: ReadonlyArray<string>): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const some of inReads(ids)) {
    const { data, error } = await db.from('job_photo_notes').select('id, marked_of').in('id', some).not('marked_of', 'is', null).not('added_at', 'is', null)
    if (error) throw new Error(formatErrorMessage(error, 'The marked photos did not read.'))
    for (const r of (data ?? []) as Array<{ id: string; marked_of: string }>) out.set(r.id, r.marked_of)
  }
  return out
}

/**
 * Job photos by their ids, as the view draws them (punch list #497, PR 3): the photo a marked copy was drawn on when
 * it is not among the rows of the page. A photo the reader may not read, or one that is gone, is not in the answer.
 * Throws with the reason.
 */
export async function loadJobPhotosByIds(ids: ReadonlyArray<string>): Promise<UploadedPhotoRow[]> {
  const out: UploadedPhotoRow[] = []
  for (const some of inReads(ids)) {
    const { data, error } = await db.from('uploaded_photos').select(UPLOADED_PHOTOS_SELECT).eq('source', 'job').in('id', some)
    if (error) throw new Error(formatErrorMessage(error, 'The photo as taken did not read.'))
    out.push(...((data ?? []) as UploadedPhotoRow[]))
  }
  return out
}

/** The two reads Documents → Photos makes for its marked copies. */
export interface MarkedOnPageIo {
  copies: typeof loadMarkedCopiesAmong
  taken: typeof loadJobPhotosByIds
}

export function supabaseMarkedOnPageIo(): MarkedOnPageIo {
  return { copies: loadMarkedCopiesAmong, taken: loadJobPhotosByIds }
}

/** How many photos the view holds for one job (every source), for the Job Mode card's line; null when the count cannot be read. */
export async function countJobUploadedPhotos(jobId: string): Promise<number | null> {
  try {
    const { count, error } = await db.from('uploaded_photos').select('id', { count: 'exact', head: true }).eq('job_id', jobId)
    if (error) return null
    return count ?? 0
  } catch {
    return null
  }
}

/**
 * The photos of the bid a job was won from (punch list #306, PR 9): the job's `bid_id`, then the view's rows for that
 * bid, every source, newest first, at most `limit`. Empty for a job made from no bid. The view reads each row under
 * its own table's policy, so a reader who cannot read the bid is handed none. Throws with the reason.
 */
export async function loadJobBidPhotos(jobId: string, limit = 500): Promise<UploadedPhotoRow[]> {
  const { data: job, error: jobError } = await db.from('jobs_ledger').select('bid_id').eq('id', jobId).maybeSingle()
  if (jobError) throw new Error(formatErrorMessage(jobError, 'The bid’s photos did not read.'))
  const bidId = (job as { bid_id?: string | null } | null)?.bid_id
  if (!bidId) return []
  const { data, error } = await db.from('uploaded_photos').select(UPLOADED_PHOTOS_SELECT).eq('bid_id', bidId).order('taken_at', { ascending: false }).order('id', { ascending: false }).limit(limit)
  if (error) throw new Error(formatErrorMessage(error, 'The bid’s photos did not read.'))
  return (data ?? []) as UploadedPhotoRow[]
}

export type JobPhotoLinks = { google_drive_link: string | null; job_pictures_link: string | null }

/** The job's two folder links, for a door that opens the window without the job's row in hand; null when the read fails. */
export async function loadJobPhotoLinks(jobId: string): Promise<JobPhotoLinks | null> {
  try {
    const { data } = await db.from('jobs_ledger').select('google_drive_link, job_pictures_link').eq('id', jobId).maybeSingle()
    const row = data as Partial<JobPhotoLinks> | null
    if (!row) return null
    return { google_drive_link: row.google_drive_link ?? null, job_pictures_link: row.job_pictures_link ?? null }
  } catch {
    return null
  }
}

/** The reads and writes the Job photos window makes (PR 3; the links and the thread line PR 4); a test hands its own. */
export interface JobPhotosWindowIo {
  rows: (jobId: string) => Promise<UploadedPhotoRow[]>
  /** The photos of the bid the job was won from (punch list #306, PR 9); a window handed no such read lists the job's alone. */
  bidRows?: (jobId: string) => Promise<UploadedPhotoRow[]>
  /** The job's marked copies, each id to the id of the photo it was drawn on (punch list #497); a window handed no such read says *marked* on no tile. */
  markedCopies?: (jobId: string) => Promise<ReadonlyMap<string, string>>
  drive: JobPhotosIo
  photos: UploadedPhotosIo
  shots: ShotIo
  add: typeof addJobPhotoNotes
  editWords: typeof editJobPhotoNoteWords
  /** The job's folder links when the door did not hand them over. */
  links: typeof loadJobPhotoLinks
  /** The one line on the job's thread after the press, best-effort. A marked copy's note is written under the copy's id, `noteId` (punch list #497, PR 2). */
  thread: (jobId: string, authorUserId: string, body: string, noteId?: string) => Promise<boolean>
}

export function supabaseJobPhotosWindowIo(): JobPhotosWindowIo {
  return { rows: loadJobUploadedPhotos, bidRows: loadJobBidPhotos, markedCopies: loadJobMarkedCopies, drive: supabaseJobPhotosIo(), photos: supabaseUploadedPhotosIo(), shots: jobPhotoNotesShotIo, add: addJobPhotoNotes, editWords: editJobPhotoNoteWords, links: loadJobPhotoLinks, thread: postJobThreadNoteBody }
}
