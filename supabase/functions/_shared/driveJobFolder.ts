/**
 * A job's Drive folder, read and written through the service account (lifted from drive-link, Messages cut 10, so the
 * office's door and the photo-save sweep share one implementation; cut 7e lifted the rest, so messages-email reads a
 * file's bytes and makes our link to it as drive-link does). A job is one of the spine's three: a GC project
 * (`gc_projects.drive_folder_url`, with its Plans and Team only halves), a bid (`bids.drive_link`) or a Pipeline job
 * (`jobs_ledger.google_drive_link`). A bid's or a Pipeline job's folder has no halves. A photo lands in Team only › Photos
 * under the job's folder, or in a Pipeline job's own Customer Pictures folder when that link is plainly a Drive folder
 * (`photoLanding`, the lead, 2026-10-13).
 */
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { DRIVE, driveFolderIdFromUrl, findExistingFile, findOrCreateFolder } from './driveUpload.ts'
import { DRIVE_FOLDER_MIME, LINK_TOKEN_BYTES, fileLinkUrl, linkToken, photoLanding, type JobRef } from './driveLink.ts'
import { readDriveSettings } from './driveSettings.ts'
import { JOB_FOLDER_TREE } from './whereFilesGo.ts'
import { FolderTree, JOB_FOLDER_COLUMNS, trashMadeFolder, type JobFolderRow } from './jobFolders.ts'
import { sha256Hex } from './gcTradeLink.ts'

export type Half = 'plans' | 'team_only'

export interface JobFolder {
  folderId: string
  /** The halves, or null where a job's folder has none. */
  plansId: string | null
  teamId: string | null
}

export async function driveGet<T>(token: string, url: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`Drive answered ${res.status}`)
  return (await res.json()) as T
}

/** A child folder by its name, or null; never made here. */
export async function childFolder(token: string, parentId: string, name: string): Promise<string | null> {
  const q = encodeURIComponent(`'${parentId}' in parents and name = '${name.replace(/'/g, "\\'")}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false`)
  const body = await driveGet<{ files?: { id: string }[] }>(token, `${DRIVE}/files?q=${q}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`)
  return body.files?.[0]?.id ?? null
}

/** The job's folder and its halves, from the row that holds its link. */
export async function jobFolder(admin: SupabaseClient, token: string, job: JobRef): Promise<JobFolder | null> {
  let url: string | null = null
  if ('project_id' in job) {
    const { data } = await admin.from('gc_projects').select('drive_folder_url').eq('project_id', job.project_id).maybeSingle()
    url = (data as { drive_folder_url?: string } | null)?.drive_folder_url ?? null
  } else if ('bid_id' in job) {
    const { data } = await admin.from('bids').select('drive_link').eq('id', job.bid_id).maybeSingle()
    url = (data as { drive_link?: string } | null)?.drive_link ?? null
  } else {
    const { data } = await admin.from('jobs_ledger').select('google_drive_link').eq('id', job.jobs_ledger_id).maybeSingle()
    url = (data as { google_drive_link?: string } | null)?.google_drive_link ?? null
  }
  const folderId = driveFolderIdFromUrl(url)
  if (!folderId) return null
  if (!('project_id' in job)) return { folderId, plansId: null, teamId: null }
  const [plansId, teamId] = await Promise.all([childFolder(token, folderId, 'Plans'), childFolder(token, folderId, 'Team only')])
  return { folderId, plansId, teamId }
}

/** A folder path under the job's folder, made as needed: Team only → Sent by us, and the like. */
export async function landingFolder(token: string, folder: JobFolder, path: readonly string[]): Promise<string> {
  let parent = folder.folderId
  for (const name of path) parent = (await findOrCreateFolder(token, parent, name)).id
  return parent
}

/**
 * The folder a job's photos land in, made as needed, or null when the job has no Drive folder yet. A Pipeline job with
 * its folder but no pictures folder gets Customer Pictures made under it the first time a photo lands, and the link
 * written on the job, when the office's choice is as-needed (Where files go, punch list #211, PR 3); up front, the
 * press made it already and a job with none keeps landing in Team only › Photos.
 */
export async function photoFolderFor(admin: SupabaseClient, token: string, job: JobRef): Promise<string | null> {
  const r = await photoFolderOrWhy(admin, token, job)
  return 'id' in r ? r.id : null
}

/**
 * The same, with the reason when there is no folder to land in. A Pipeline job with no Drive folder gets one made on its
 * first photo (v2.6284, the tree under the customer: `FolderTree.placeJob`, the press's own rule), so a photo never waits
 * on a press; a job whose folder is held (outside the Shared Drive, not a folder, not shared) answers the hold's words.
 */
export async function photoFolderOrWhy(admin: SupabaseClient, token: string, job: JobRef): Promise<{ id: string } | { why: string }> {
  let picturesFolderId: string | null = null
  if ('jobs_ledger_id' in job) {
    const { data } = await admin.from('jobs_ledger').select(`${JOB_FOLDER_COLUMNS}, drive_folder_hold`).eq('id', job.jobs_ledger_id).maybeSingle()
    let row = data as (JobFolderRow & { drive_folder_hold: string | null }) | null
    if (!row) return { why: 'That job is gone.' }
    if (!driveFolderIdFromUrl(row.google_drive_link) || row.drive_folder_hold) {
      // No folder yet, or one held: the tree places it (or says again why it cannot), with the service account's own settings.
      const saJson = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON') ?? ''
      const settings = await readDriveSettings(admin, Deno.env.get('DRIVE_JOBS_FOLDER_ID'))
      if (!settings.rootFolderId) return { why: 'The jobs root is not set yet. Set it on Documents → Where files go.' }
      const appEmail = String((JSON.parse(saJson || '{}') as { client_email?: string }).client_email ?? '')
      const tree = new FolderTree(admin, token, settings, settings.rootFolderId, appEmail)
      const placed = await tree.placeJob(row)
      if (placed.hold) return { why: placed.hold.why }
      const { data: again } = await admin.from('jobs_ledger').select(`${JOB_FOLDER_COLUMNS}, drive_folder_hold`).eq('id', job.jobs_ledger_id).maybeSingle()
      row = (again as (JobFolderRow & { drive_folder_hold: string | null }) | null) ?? row
    }
    picturesFolderId = driveFolderIdFromUrl(row.job_pictures_link ?? null)
    if (!picturesFolderId && !String(row?.job_pictures_link ?? '').trim()) {
      const jobFolderId = driveFolderIdFromUrl(row?.google_drive_link ?? null)
      if (jobFolderId && (await readDriveSettings(admin, Deno.env.get('DRIVE_JOBS_FOLDER_ID'))).foldersMade === 'as-needed') {
        const made = await findOrCreateFolder(token, jobFolderId, JOB_FOLDER_TREE.pictures)
        const { data: written } = await admin
          .from('jobs_ledger')
          .update({ job_pictures_link: `https://drive.google.com/drive/folders/${made.id}` })
          .eq('id', job.jobs_ledger_id)
          .or('job_pictures_link.is.null,job_pictures_link.eq.')
          .select('id')
        picturesFolderId = made.id
        if ((written ?? []).length === 0) {
          // Another run wrote the job's pictures folder first: the photo lands where the row says, and a folder made
          // here goes back to the trash (one job, one folder, v2.9626).
          const { data: now } = await admin.from('jobs_ledger').select('job_pictures_link').eq('id', job.jobs_ledger_id).maybeSingle()
          const theirs = driveFolderIdFromUrl((now as { job_pictures_link?: string | null } | null)?.job_pictures_link ?? null)
          if (theirs && theirs !== made.id) {
            if (made.created) await trashMadeFolder(token, made.id)
            picturesFolderId = theirs
          }
        }
      }
    }
  }
  const landing = photoLanding(job, picturesFolderId)
  if (landing.kind === 'pictures') return { id: landing.folderId }
  const folder = await jobFolder(admin, token, job)
  return folder ? { id: await landingFolder(token, folder, landing.path) } : { why: 'That job has no Drive folder yet.' }
}

/** The first of a photo's names the folder does not hold yet: `nameFor(taken)` gives the next, *(2)* and on. */
export async function freeName(token: string, folderId: string, nameFor: (taken: ReadonlySet<string>) => string, tries = 20): Promise<string> {
  const taken = new Set<string>()
  for (let i = 0; i < tries; i += 1) {
    const name = nameFor(taken)
    if (!(await findExistingFile(token, folderId, name))) return name
    taken.add(name)
  }
  throw new Error('Too many photos of that name in the folder.')
}

/** Every file in a folder that is not in the trash, by id with its name; read a page at a time (punch list #297). */
export async function folderFiles(token: string, folderId: string): Promise<Map<string, string>> {
  const files = new Map<string, string>()
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`)
  let page = ''
  for (let i = 0; i < 50; i += 1) {
    const body = await driveGet<{ files?: { id: string; name: string }[]; nextPageToken?: string }>(
      token,
      `${DRIVE}/files?q=${q}&fields=nextPageToken,files(id,name)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${page}`,
    )
    for (const f of body.files ?? []) files.set(f.id, f.name)
    if (!body.nextPageToken) break
    page = `&pageToken=${encodeURIComponent(body.nextPageToken)}`
  }
  return files
}

/** One file's name, the folders it sits in and whether it is in the trash; null when Drive no longer holds it (#297). */
export async function driveFileState(token: string, fileId: string): Promise<{ name: string; parents: string[]; trashed: boolean } | null> {
  const res = await fetch(`${DRIVE}/files/${encodeURIComponent(fileId)}?fields=name,parents,trashed&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Drive answered ${res.status} when the app read a file.`)
  const meta = (await res.json()) as { name?: string; parents?: string[]; trashed?: boolean }
  return { name: meta.name ?? '', parents: meta.parents ?? [], trashed: meta.trashed === true }
}

/** Whether a Drive file sits inside the job's folder, by its parents, a few levels up; and which half it is in. */
export async function halfInside(token: string, folder: JobFolder, fileId: string): Promise<Half | null> {
  let id = fileId
  for (let i = 0; i < 6; i += 1) {
    const meta = await driveGet<{ parents?: string[] }>(token, `${DRIVE}/files/${encodeURIComponent(id)}?fields=parents&supportsAllDrives=true`)
    const parent = meta.parents?.[0]
    if (!parent) return null
    if (folder.plansId && parent === folder.plansId) return 'plans'
    if (folder.teamId && parent === folder.teamId) return 'team_only'
    // A bid's or a Pipeline job's folder has no halves: inside it is Team only.
    if (parent === folder.folderId) return folder.plansId || folder.teamId ? null : 'team_only'
    id = parent
  }
  return null
}

/** A Drive file's name, type and size; a Google Doc or a folder has no size. */
export interface DriveFileMeta {
  name: string
  mimeType: string
  size: number | null
}

export async function driveFileMeta(token: string, fileId: string): Promise<DriveFileMeta> {
  const meta = await driveGet<{ name: string; mimeType: string; size?: string }>(token, `${DRIVE}/files/${encodeURIComponent(fileId)}?fields=name,mimeType,size&supportsAllDrives=true`)
  return { name: meta.name, mimeType: meta.mimeType, size: meta.size == null ? null : Number(meta.size) }
}

/** A Drive file's bytes as Drive answers them (`alt=media`): the open door streams the body, a send reads it whole. */
export function driveMedia(token: string, fileId: string): Promise<Response> {
  return fetch(`${DRIVE}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } })
}

/**
 * A Drive file's bytes, whole, for a send that carries the file. Past `maxBytes` it is refused, by Drive's own length when
 * it gives one and else as the bytes come, so a file is never held past the cap. Null when Drive has no bytes for it.
 */
export async function driveFileBytes(token: string, fileId: string, maxBytes: number): Promise<Uint8Array | 'tooBig' | null> {
  const res = await driveMedia(token, fileId)
  if (!res.ok || !res.body) return null
  const length = Number(res.headers.get('Content-Length') ?? '')
  if (Number.isFinite(length) && length > maxBytes) {
    void res.body.cancel().catch(() => {})
    return 'tooBig'
  }
  const parts: Uint8Array[] = []
  let total = 0
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > maxBytes) {
      void reader.cancel().catch(() => {})
      return 'tooBig'
    }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** Why our link to a file was not made. */
export type LinkRefusal = 'notInFolder' | 'teamOnlyFolder' | 'failed'

/**
 * Our link to one file inside the job's folder (cut 7b's `drive_links`, by the link's SHA-256): the app's own page,
 * `<origin>/f/<link>`. A file whose parents do not reach the job's folder is refused. A plan set's folder in Plans links
 * as the folder; a Team only folder has no bytes to hand over, so it is refused.
 */
export async function makeDriveLink(
  admin: SupabaseClient,
  token: string,
  input: { job: JobRef; folder: JobFolder; driveFileId: string; messageId: string | null; madeBy: string; origin: string },
): Promise<{ ok: true; linkId: string; url: string; half: Half; meta: DriveFileMeta } | { ok: false; why: LinkRefusal }> {
  const half = await halfInside(token, input.folder, input.driveFileId)
  if (!half) return { ok: false, why: 'notInFolder' }
  const meta = await driveFileMeta(token, input.driveFileId)
  if (meta.mimeType === DRIVE_FOLDER_MIME && half !== 'plans') return { ok: false, why: 'teamOnlyFolder' }
  const link = linkToken(crypto.getRandomValues(new Uint8Array(LINK_TOKEN_BYTES)))
  const { data: made, error } = await admin
    .from('drive_links')
    .insert({
      token_hash: await sha256Hex(link),
      ...input.job,
      drive_file_id: input.driveFileId,
      half,
      name: meta.name.slice(0, 300),
      mime: meta.mimeType,
      size_bytes: meta.size,
      message_id: input.messageId,
      made_by: input.madeBy,
    })
    .select('id')
    .single()
  if (error || !made) return { ok: false, why: 'failed' }
  return { ok: true, linkId: (made as { id: string }).id, url: fileLinkUrl(input.origin, link), half, meta }
}
