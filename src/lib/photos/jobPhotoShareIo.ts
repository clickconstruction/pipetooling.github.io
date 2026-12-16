/**
 * The browser's half of sharing the photos just added (punch list #501, `jobPhotoShare.ts`). Not pure.
 *
 * A phone opens its share sheet only inside the press that asked for it, so the pictures are read into files as soon as
 * the add press lands, while the tiles' object URLs still stand, and the Share press hands over files already in hand.
 */
import { canSharePhotos, downloadFile, sharePhotos } from '../materials/photoShare'

export interface JobPhotoShareIo {
  /** A tile's picture as a file under the given name, or null when its bytes are gone. */
  fileOf: (previewUrl: string, name: string) => Promise<File | null>
  /** Whether this device's share sheet takes these files. */
  canShare: (files: ReadonlyArray<File>) => boolean
  /** True when shared, false when the person backed out. Throws when the phone refused. */
  share: (files: ReadonlyArray<File>, text: string) => Promise<boolean>
  /** A desk's way: each file lands in Downloads. */
  download: (files: ReadonlyArray<File>) => void
}

async function fileOfPreview(previewUrl: string, name: string): Promise<File | null> {
  try {
    const res = await fetch(previewUrl)
    if (!res.ok) return null
    const blob = await res.blob()
    return new File([blob], name, { type: blob.type || 'image/jpeg' })
  } catch {
    return null
  }
}

export const browserJobPhotoShareIo: JobPhotoShareIo = {
  fileOf: fileOfPreview,
  canShare: canSharePhotos,
  share: sharePhotos,
  download: (files) => {
    for (const f of files) downloadFile(f)
  },
}
