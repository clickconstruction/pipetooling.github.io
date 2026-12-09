/**
 * Punch list #501, step 2: the photo-share function's rules, pure, so the app's tests read them as the function does.
 * One link to up to ten photos of one job (`job_photo_shares`) opens at `<app>/ph/<link>` with no sign-in. The page
 * asks the function, which answers the photos and their words, or why the link opens nothing: turned off, ended, or
 * unknown. A link on a site whose secrecy is on (#439) reads as turned off while it is on.
 *
 * What the answer carries is what was meant to travel: the job's name and each photo's own words. Never the address,
 * the taker's name, the stage, or where the photo was taken.
 *
 * No imports, so the app's tests import it as the function does.
 */

/** A link lives this long from the day it is made. The table's default says the same. */
export const PHOTO_SHARE_DAYS = 30

/** How many photos one link holds. The table's check says the same. */
export const PHOTO_SHARE_MAX = 10

/** Over this, a photo does not come through the stream. A job photo is 2 MB at most in the bucket. */
export const PHOTO_SHARE_STREAM_CAP_BYTES = 25 * 1024 * 1024

/** A link's token: 16 random bytes as base64url, 22 characters, short enough for a text. */
export const PHOTO_SHARE_TOKEN_BYTES = 16

/** What a link's row says, as the open door reads it. */
export interface PhotoShareRow {
  id: string
  job_id: string
  photo_ids: string[]
  made_at: string
  ends_at: string
  cut_at: string | null
}

/** Why a link opens nothing. A link on a secret site reads the same as one turned off. */
export type PhotoShareOff = 'cut' | 'ended' | 'unknown'

/** A photo's row, as the open door reads it. */
export interface PhotoShareNote {
  id: string
  description: string | null
  storage_path: string | null
  drive_file_id: string | null
}

/** One photo in the answer: its id, its own words and where its bytes come from. */
export interface PhotoSharePhoto {
  id: string
  words: string
  url: string
}

/** The open door's answer. */
export type PhotoShareAnswer = { kind: 'photos'; job: string; sentAt: string; endsAt: string; photos: PhotoSharePhoto[] } | { kind: 'off'; why: PhotoShareOff }

/** A link's token as the path carries it: base64url. */
export function photoShareTokenShape(token: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(token)
}

/** A new link's token from random bytes. */
export function photoShareToken(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

/** Whether a link opens, and why not. `secret` is whether the job's site has secrecy on today. */
export function photoShareOff(row: Pick<PhotoShareRow, 'ends_at' | 'cut_at'> | null, now: Date, secret: boolean): PhotoShareOff | null {
  if (!row) return 'unknown'
  if (row.cut_at) return 'cut'
  if (new Date(row.ends_at).getTime() <= now.getTime()) return 'ended'
  if (secret) return 'cut'
  return null
}

/** The link's photos in the order the link keeps, a photo since deleted skipped, one with no bytes anywhere skipped. */
export function photoShareNotesInOrder(ids: ReadonlyArray<string>, notes: ReadonlyArray<PhotoShareNote>): PhotoShareNote[] {
  const byId = new Map(notes.map((n) => [n.id, n]))
  const out: PhotoShareNote[] = []
  for (const id of ids) {
    const n = byId.get(id)
    if (n && (n.drive_file_id || n.storage_path)) out.push(n)
  }
  return out
}

/**
 * A photo's bucket copy is the object named by the photo's own id, `<job>/<photo id>.<ext>`, where the phone put it.
 * The path, or null for any other: the open door reads no other object for a photo.
 */
export function photoShareOwnBucketPath(note: Pick<PhotoShareNote, 'id' | 'storage_path'>): string | null {
  const path = note.storage_path ?? ''
  const m = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.[a-z0-9]{1,5}$/i.exec(path)
  return m && m[1]!.toLowerCase() === note.id.toLowerCase() ? path : null
}

/** Where one photo's bytes come from: the function's own stream. */
export function photoShareStreamUrl(supabaseUrl: string, token: string, photoId: string): string {
  return `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/photo-share?t=${encodeURIComponent(token)}&p=${encodeURIComponent(photoId)}`
}

/** The answer for a link that opens. A link whose photos are all gone reads as unknown. */
export function photoShareAnswer(input: { row: PhotoShareRow; jobName: string | null; notes: ReadonlyArray<PhotoShareNote>; supabaseUrl: string; token: string }): PhotoShareAnswer {
  const notes = photoShareNotesInOrder(input.row.photo_ids, input.notes)
  if (notes.length === 0) return { kind: 'off', why: 'unknown' }
  return {
    kind: 'photos',
    job: (input.jobName ?? '').trim(),
    sentAt: input.row.made_at,
    endsAt: input.row.ends_at,
    photos: notes.map((n) => ({ id: n.id, words: (n.description ?? '').trim(), url: photoShareStreamUrl(input.supabaseUrl, input.token, n.id) })),
  }
}

/** A streamed photo's name: its place in the set. Never the taker's name, which the Drive file's name carries. */
export function photoShareFileName(index: number): string {
  return `photo-${index + 1}.jpg`
}
