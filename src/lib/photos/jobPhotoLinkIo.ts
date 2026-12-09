/**
 * The browser's and the database's half of a link to a few of a job's photos (punch list #501, step 3,
 * `jobPhotoLink.ts`). Not pure. The interface stands alone so the press is drawn and tested with a stand-in.
 */
import type { JobPhotoLinkRow } from './jobPhotoLink'

export interface JobPhotoLinkIo {
  /** Fresh random bytes for a link's token. */
  randomBytes: (count: number) => Uint8Array
  /** The SHA-256 of a link's token, the only form the table keeps. */
  sha256: (text: string) => Promise<ArrayBuffer>
  /** The site's own origin, which the link opens on. */
  origin: () => string
  /** Whether this job's site is kept secret, so nothing leaves it by a link. Throws when it cannot be read. */
  secret: (jobId: string) => Promise<boolean>
  /** Writes a new link's row. Throws with the database's reason when it is refused. */
  make: (row: { token_hash: string; job_id: string; photo_ids: string[]; made_by: string }) => Promise<void>
  /** The links a job has given out, as the caller may read them. */
  list: (jobId: string) => Promise<JobPhotoLinkRow[]>
  /** Turns a link off. A link turned off stays off. */
  cut: (id: string) => Promise<void>
  /** Whether this device has a share sheet that takes words. */
  canShareText: () => boolean
  /** True when shared, false when the person backed out. Throws when the phone refused. Runs inside the press. */
  shareText: (text: string) => Promise<boolean>
  /** Puts the link on the clipboard. Throws when the browser refused. */
  copy: (text: string) => Promise<void>
}
