/**
 * The browser's and the database's half of a link to a few of a job's photos (punch list #501, step 3,
 * `jobPhotoLink.ts`). Not pure. The interface stands alone so the press is drawn and tested with a stand-in.
 */
import { supabase } from '../supabase'
import type { JobPhotoLinkRow } from './jobPhotoLink'

export interface JobPhotoLinkIo {
  /** Fresh random bytes for a link's token. */
  randomBytes: (count: number) => Uint8Array
  /** The SHA-256 of a link's token, the only form the table keeps. */
  sha256: (text: string) => Promise<ArrayBuffer>
  /** The origin that served the app. The link's page opens on it, and the production app hands the link out on the short host. */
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

async function shareLinkText(text: string): Promise<boolean> {
  try {
    await navigator.share({ text })
    return true
  } catch (e) {
    if ((e as { name?: string }).name === 'AbortError') return false
    throw e
  }
}

const LINK_COLUMNS = 'id, photo_ids, made_by, made_at, ends_at, cut_at, opens, last_opened_at'

export const browserJobPhotoLinkIo: JobPhotoLinkIo = {
  randomBytes: (count) => crypto.getRandomValues(new Uint8Array(count)),
  sha256: (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)),
  // The origin that served the app. `linkHandUrl` turns the production app's into the short host.
  origin: () => window.location.origin,
  secret: async (jobId) => {
    const { data, error } = await supabase.rpc('job_site_is_secret', { p_job_id: jobId })
    if (error) throw error
    return data === true
  },
  make: async (row) => {
    const { error } = await supabase.from('job_photo_shares').insert(row)
    if (error) throw error
  },
  list: async (jobId) => {
    const { data, error } = await supabase.from('job_photo_shares').select(LINK_COLUMNS).eq('job_id', jobId).order('made_at', { ascending: false }).limit(50)
    if (error) throw error
    return data ?? []
  },
  // The database stamps the time and the person itself; a link turned off stays off.
  cut: async (id) => {
    const { error } = await supabase.from('job_photo_shares').update({ cut_at: new Date().toISOString() }).eq('id', id)
    if (error) throw error
  },
  // A phone's share sheet, as the photos' own press reads it: a touch device that can share.
  canShareText: () => typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && typeof navigator.share === 'function',
  shareText: shareLinkText,
  copy: (text) => navigator.clipboard.writeText(text),
}
