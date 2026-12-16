import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { googleAccessToken } from '../_shared/driveUpload.ts'
import { driveMedia } from '../_shared/driveJobFolder.ts'
import { driveNodeReader, jobPhotoLinks, jobPhotoPlace } from '../_shared/jobPhotoPlace.ts'
import { publicViewDecision } from '../_shared/publicViewCounting.ts'
import { sha256Hex } from '../_shared/gcTradeLink.ts'
import {
  PHOTO_SHARE_STREAM_CAP_BYTES,
  isUuid,
  photoShareAnswer,
  photoShareFileName,
  photoShareNotesInOrder,
  photoShareOff,
  photoShareOwnBucketPath,
  photoShareTokenShape,
  type PhotoShareNote,
  type PhotoShareRow,
} from '../_shared/photoShare.ts'

/**
 * Punch list #501, step 2: the open door of a link to a few of a job's photos (`job_photo_shares`). No sign-in: the
 * link is the key, found by its SHA-256. The link is made by the app itself, an insert under the table's own policy,
 * so this function has no signed-in door.
 *
 *   GET ?t=<link>           → { kind: 'photos', job, sentAt, endsAt, photos: [{ id, words, url }] }, or
 *                             { kind: 'off', why } for a link turned off, ended or unknown (404 unknown, 410 the rest).
 *                             Counts one open on the row; a teammate signed in on this browser, or `?preview=1`, is
 *                             not counted, as on the portals.
 *   GET ?t=<link>&p=<photo> → that photo's bytes, for a photo the link holds: from the job's Drive folder once the
 *                             sweep has filed it, else from the private bucket. Streamed, never held whole.
 *
 * A filed photo is answered only when its Drive file is a picture inside the job's own photo folders, the two the Job
 * photos window reads (`jobPhotoPlace`: the job's pictures folder, Team only › Photos under the job's folder, and the
 * same under a second folder of the job's name beside it). A bucket copy is answered only from the object named by
 * the photo's own id. Anything else answers as unknown.
 *
 * The answer carries the job's name and each photo's own words. Never the address, the taker, the stage or where a
 * photo was taken. A link on a site whose secrecy is on (#439) answers as turned off while it is on.
 *
 * Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, GOOGLE_SERVICE_ACCOUNT_JSON. config.toml keeps
 * verify_jwt = false: a link opens with no sign-in.
 */

const BUCKET = 'job-photo-notes'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } })
}

const off = (why: 'cut' | 'ended' | 'unknown') => json({ kind: 'off', why }, why === 'unknown' ? 404 : 410)

async function readRow(admin: SupabaseClient, token: string): Promise<PhotoShareRow | null> {
  const { data } = await admin.from('job_photo_shares').select('id, job_id, photo_ids, made_at, ends_at, cut_at').eq('token_hash', await sha256Hex(token)).maybeSingle()
  return (data as PhotoShareRow | null) ?? null
}

async function siteIsSecret(admin: SupabaseClient, jobId: string): Promise<boolean> {
  const { data, error } = await admin.rpc('job_site_secret_core', { p_job_id: jobId })
  // A read that fails closes the door: a secret site is never opened on a guess.
  if (error) return true
  return data === true
}

async function readNotes(admin: SupabaseClient, row: PhotoShareRow): Promise<PhotoShareNote[]> {
  const { data } = await admin.from('job_photo_notes').select('id, description, storage_path, drive_file_id').eq('job_id', row.job_id).in('id', row.photo_ids).not('added_at', 'is', null)
  return (data as PhotoShareNote[] | null) ?? []
}

function photoHeaders(index: number, type: string, length: string | null): HeadersInit {
  return {
    ...corsHeaders,
    'Content-Type': type.startsWith('image/') ? type : 'image/jpeg',
    'Content-Disposition': `inline; filename="${photoShareFileName(index)}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(length ? { 'Content-Length': length } : {}),
  }
}

/** The filed photo from Drive, when its file is a picture inside the job's own photo folders; null when it is not, or Drive did not hand it over. */
async function drivePhoto(admin: SupabaseClient, saJson: string, row: PhotoShareRow, fileId: string, index: number): Promise<Response | null> {
  const token = await googleAccessToken(saJson)
  const { data: job } = await admin.from('jobs_ledger').select('job_pictures_link, google_drive_link').eq('id', row.job_id).maybeSingle()
  const place = await jobPhotoPlace(driveNodeReader(token), jobPhotoLinks(job as { job_pictures_link?: string | null; google_drive_link?: string | null } | null), fileId).catch(() => null)
  if (!place) return null
  const file = await driveMedia(token, fileId)
  if (!file.ok || !file.body) {
    void file.body?.cancel().catch(() => {})
    return null
  }
  const length = file.headers.get('Content-Length')
  if (length && Number(length) > PHOTO_SHARE_STREAM_CAP_BYTES) {
    void file.body.cancel().catch(() => {})
    return off('unknown')
  }
  return new Response(file.body, { status: 200, headers: photoHeaders(index, place.mime, length) })
}

async function streamPhoto(admin: SupabaseClient, row: PhotoShareRow, photoId: string): Promise<Response> {
  const notes = photoShareNotesInOrder(row.photo_ids, await readNotes(admin, row))
  const index = notes.findIndex((n) => n.id === photoId)
  const note = notes[index]
  if (!note) return off('unknown')
  if (note.drive_file_id) {
    const saJson = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON')
    if (!saJson) return json({ error: 'failed' }, 500)
    const filed = await drivePhoto(admin, saJson, row, note.drive_file_id, index)
    if (filed) return filed
    // Drive did not answer for it: the bucket copy, when the sweep has not let it go yet.
  }
  const ownPath = photoShareOwnBucketPath(note)
  if (!ownPath) return off('unknown')
  const { data: blob } = await admin.storage.from(BUCKET).download(ownPath)
  if (!blob) return off('unknown')
  return new Response(blob.stream(), { status: 200, headers: photoHeaders(index, blob.type || 'image/jpeg', String(blob.size)) })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'GET') return json({ error: 'Open a link with GET.' }, 405)
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) return json({ error: 'failed' }, 500)
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })
    const url = new URL(req.url)
    const token = url.searchParams.get('t')?.trim() ?? ''
    if (!photoShareTokenShape(token)) return off('unknown')
    const row = await readRow(admin, token)
    const why = photoShareOff(row, new Date(), row ? await siteIsSecret(admin, row.job_id) : false)
    if (why || !row) return off(why ?? 'unknown')

    const photoId = url.searchParams.get('p')?.trim() ?? ''
    if (photoId) {
      if (!isUuid(photoId) || !row.photo_ids.includes(photoId)) return off('unknown')
      return await streamPhoto(admin, row, photoId)
    }

    const [{ data: job }, notes] = await Promise.all([admin.from('jobs_ledger').select('job_name').eq('id', row.job_id).maybeSingle(), readNotes(admin, row)])
    const answer = photoShareAnswer({ row, jobName: (job as { job_name: string | null } | null)?.job_name ?? null, notes, supabaseUrl, token })
    if (answer.kind === 'off') return off(answer.why)
    // Who looked: outside counts; a signed-in teammate or a preview does not.
    const decision = await publicViewDecision(req, admin, Deno.env.get('SUPABASE_ANON_KEY'))
    if (decision.count) void admin.rpc('job_photo_share_opened', { p_id: row.id }).then(() => {}, () => {})
    return json(answer)
  } catch {
    return json({ error: 'failed' }, 500)
  }
})
