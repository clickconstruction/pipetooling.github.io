/**
 * Whether a Drive file is one of a job's own pictures, by where it sits. The link page (`photo-share`) asks before
 * it sends a picture's bytes: a filed photo is answered only when it is a picture inside the job's own photo folders.
 *
 * The folders are where the photo sweep lands a Pipeline job's photos (`photoLanding`), the two `job-photos` reads:
 *
 *   - the folder `jobs_ledger.job_pictures_link` names, when that link is plainly a Drive folder;
 *   - Customer Pictures, and Team only › Photos, under the job's own folder (`jobs_ledger.google_drive_link`);
 *   - the same two under a second folder of the job's own name beside its folder. A job that had no folder could be
 *     given two in the same second, and a photo filed in the one the job does not keep is still that job's photo.
 *
 * The rule is pure: it reads Drive through a reader it is handed, so the app's tests run it on a made-up tree.
 */
import { DRIVE, driveFolderIdFromUrl } from './driveUpload.ts'
import { DRIVE_FOLDER_MIME } from './driveLink.ts'
import { JOB_FOLDER_TREE } from './whereFilesGo.ts'

/** A Drive file or folder as the rule reads it. */
export interface DriveNode {
  id: string
  name: string
  mimeType: string
  /** The folder it sits in; null at the top of a drive. */
  parentId: string | null
}

/** One Drive file's or folder's facts, or null when Drive does not show it. */
export type ReadDriveNode = (id: string) => Promise<DriveNode | null>

/** The two folders a job's row names. */
export interface JobPhotoLinks {
  /** `job_pictures_link`, when it is plainly a Drive folder. */
  picturesId: string | null
  /** `google_drive_link`, the job's own folder. */
  jobFolderId: string | null
}

/** Where a job's picture sits: the pictures folder, Team only › Photos, or either under a second folder of the job's name. */
export type JobPhotoPlace = 'pictures' | 'photos' | 'twin'

export function jobPhotoLinks(row: { job_pictures_link?: string | null; google_drive_link?: string | null } | null): JobPhotoLinks {
  return { picturesId: driveFolderIdFromUrl(row?.job_pictures_link ?? null), jobFolderId: driveFolderIdFromUrl(row?.google_drive_link ?? null) }
}

/** The folders that are the job's own: the one its row links, and the one its pictures folder sits in. */
async function ownJobFolders(read: ReadDriveNode, links: JobPhotoLinks): Promise<DriveNode[]> {
  const out: DriveNode[] = []
  const own = links.jobFolderId ? await read(links.jobFolderId) : null
  if (own) out.push(own)
  const pictures = links.picturesId ? await read(links.picturesId) : null
  if (pictures && pictures.name === JOB_FOLDER_TREE.pictures && pictures.parentId && pictures.parentId !== own?.id) {
    const above = await read(pictures.parentId)
    if (above) out.push(above)
  }
  return out
}

/**
 * Where the file sits among the job's own photo folders, with its kind, or null when it is not a picture there: not
 * shown by Drive, not a picture, or in a folder that is not the job's.
 */
export async function jobPhotoPlace(read: ReadDriveNode, links: JobPhotoLinks, fileId: string): Promise<{ place: JobPhotoPlace; mime: string } | null> {
  if (!links.picturesId && !links.jobFolderId) return null
  const file = await read(fileId)
  if (!file || !file.parentId || !file.mimeType.startsWith('image/')) return null
  if (links.picturesId && file.parentId === links.picturesId) return { place: 'pictures', mime: file.mimeType }

  // The folder it sits in is a photo folder by its name and place: Customer Pictures under a job folder, or Photos
  // under that folder's Team only.
  const holder = await read(file.parentId)
  if (!holder || holder.mimeType !== DRIVE_FOLDER_MIME || !holder.parentId) return null
  let place: 'pictures' | 'photos'
  let above: string
  if (holder.name === JOB_FOLDER_TREE.pictures) {
    place = 'pictures'
    above = holder.parentId
  } else if (holder.name === JOB_FOLDER_TREE.photos) {
    const team = await read(holder.parentId)
    if (!team || team.name !== JOB_FOLDER_TREE.teamOnly || !team.parentId) return null
    place = 'photos'
    above = team.parentId
  } else return null
  if (links.jobFolderId && above === links.jobFolderId) return { place, mime: file.mimeType }

  // A second folder of the job's own name beside one of its own folders.
  const candidate = await read(above)
  if (!candidate || candidate.mimeType !== DRIVE_FOLDER_MIME || !candidate.parentId || !candidate.name) return null
  for (const own of await ownJobFolders(read, links)) {
    if (own.id === candidate.id) return { place, mime: file.mimeType }
    if (own.name === candidate.name && own.parentId === candidate.parentId) return { place: 'twin', mime: file.mimeType }
  }
  return null
}

/** The reader over Drive itself, with the service account's token: a GET of one file's facts and nothing else. */
export function driveNodeReader(token: string): ReadDriveNode {
  return async (id) => {
    const res = await fetch(`${DRIVE}/files/${encodeURIComponent(id)}?fields=id,name,mimeType,parents&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } })
    if (res.status === 403 || res.status === 404) {
      void res.body?.cancel().catch(() => {})
      return null
    }
    if (!res.ok) throw new Error(`Drive answered ${res.status} when the app read where a photo sits.`)
    const meta = (await res.json()) as { id?: string; name?: string; mimeType?: string; parents?: string[] }
    return { id: meta.id ?? id, name: meta.name ?? '', mimeType: meta.mimeType ?? '', parentId: meta.parents?.[0] ?? null }
  }
}
