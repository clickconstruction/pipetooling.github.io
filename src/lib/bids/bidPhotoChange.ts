/**
 * The rules of changing a bid's photo in the photos window (punch list #306, PR 4): which photos a person may change,
 * what the ⋯ menu holds for one, what the Select press says with its count, the check on a typed name, and the rows
 * as they stand after a rename or a remove. The function decides for real (`bid-photos`, v2.8831). These rules only
 * keep a press off the screen that the function would refuse.
 *
 * Pure. The io is `bidPhotoChangeIo.ts`.
 */
import { countedLabel } from '../batchWords'
import { BID_PHOTO_NOT_YOURS_WORDS, mayChangeBidPhoto } from './bidPhotos'
import { BID_PHOTO_NAME_MAX, type BidPhotoRow } from './bidPhotoWindow'

export const BID_PHOTO_CHANGE_WORDS = {
  select: 'Select',
  cancel: 'Cancel',
  rename: 'Rename',
  drive: 'Open in Drive ↗',
  download: 'Download',
  remove: 'Remove',
  undo: 'Undo',
  nameLabel: 'photo name',
  nameHint: 'Enter keeps it. Esc leaves it.',
  noName: 'Give the photo a name.',
  notYours: BID_PHOTO_NOT_YOURS_WORDS,
  removing: 'Removing…',
  noDownload: 'The photo did not download. Open it in Drive.',
} as const

const PHOTO_NOUN = ['photo', 'photos'] as const

/** The signed-in person as the photo rules read them. */
export interface BidPhotoCaller {
  id: string | null
  role: string | null | undefined
  /** A training account, which changes nothing. */
  readOnly: boolean
}

/** Whether this person may rename or remove this photo: the person who added it and the office, never a training account. */
export function canChangeBidPhoto(caller: BidPhotoCaller, row: Pick<BidPhotoRow, 'by_user_id'>): boolean {
  if (caller.readOnly || !caller.id) return false
  return mayChangeBidPhoto({ id: caller.id, role: caller.role }, row)
}

/** The ids of the photos this person may change. Select is offered only when it holds one. */
export function changeableIds(caller: BidPhotoCaller, rows: readonly Pick<BidPhotoRow, 'id' | 'by_user_id'>[]): Set<string> {
  return new Set(rows.filter((r) => canChangeBidPhoto(caller, r)).map((r) => r.id))
}

export type BidPhotoMenuItem = 'rename' | 'drive' | 'download' | 'remove'

/**
 * What the ⋯ menu holds for one photo, in the drawing's order. Rename and Remove are the changer's. Open in Drive is a
 * filed photo's. Download needs a picture to hand over: Drive's copy, or the app's while the photo waits.
 */
export function bidPhotoMenu(row: Pick<BidPhotoRow, 'drive_file_id'>, mayChange: boolean, hasPreview: boolean): BidPhotoMenuItem[] {
  const items: BidPhotoMenuItem[] = []
  if (mayChange) items.push('rename')
  if (row.drive_file_id) items.push('drive')
  if (row.drive_file_id || hasPreview) items.push('download')
  if (mayChange) items.push('remove')
  return items
}

/** The Select press: *Remove 2 photos*, dead with nothing picked or while a remove is out. */
export function selectRemovePress(picked: number, busy: boolean): { label: string; dead: boolean } {
  if (busy) return { label: BID_PHOTO_CHANGE_WORDS.removing, dead: true }
  return { label: countedLabel(BID_PHOTO_CHANGE_WORDS.remove, picked, PHOTO_NOUN), dead: picked <= 0 }
}

/** Why a typed name cannot be kept, or null. */
export function renameCheck(draft: string): string | null {
  const name = draft.trim()
  if (!name) return BID_PHOTO_CHANGE_WORDS.noName
  if (name.length > BID_PHOTO_NAME_MAX) return `Keep the name to ${BID_PHOTO_NAME_MAX} characters.`
  return null
}

/** The rows after one photo took a new name. */
export function renamedRows<R extends Pick<BidPhotoRow, 'id' | 'name'>>(rows: readonly R[], id: string, name: string): R[] {
  return rows.map((r) => (r.id === id ? { ...r, name } : r))
}

/** The rows after some were removed. */
export function withoutRows<R extends Pick<BidPhotoRow, 'id'>>(rows: readonly R[], ids: readonly string[]): R[] {
  const gone = new Set(ids)
  return rows.filter((r) => !gone.has(r.id))
}

/** The held photos as lines for the screen: each photo's name, then the function's own reason. */
export function heldLines(held: ReadonlyArray<{ id: string; why: string }>, rows: readonly Pick<BidPhotoRow, 'id' | 'name'>[], plainName: string): Array<{ id: string; name: string; why: string }> {
  const names = new Map(rows.map((r) => [r.id, r.name.trim()]))
  return held.map((h) => ({ id: h.id, name: names.get(h.id) || plainName, why: h.why }))
}

/** The file name a downloaded photo is saved under: its name with the picture's ending, *Photo.jpg* with no name. */
export function downloadFileName(row: Pick<BidPhotoRow, 'name'>, mime: string | null | undefined, plainName: string): string {
  const stem = (row.name.trim() || plainName).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || plainName
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/heic' ? 'heic' : mime === 'image/gif' ? 'gif' : 'jpg'
  return /\.(jpe?g|png|webp|heic|gif)$/i.test(stem) ? stem : `${stem}.${ext}`
}
