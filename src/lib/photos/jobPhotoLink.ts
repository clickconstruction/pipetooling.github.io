/**
 * One link to a few of a job's photos (punch list #501, step 3): the rules and the words of the press that makes a
 * link, and of the list of the links a job has given out. Pure.
 *
 * A link is made in two presses, never one. The first, *Make a link to 2 photos*, writes the row, which takes a moment
 * on the network. The second, *Share the link* on a phone or *Copy the link* at a desk, runs inside its own press with
 * the link in hand, which a phone asks of its share sheet. One press that did both would lose the phone's leave to
 * open the sheet while the row was being written.
 *
 * What the database keeps is the link's hash, never the link (`linkRow`), so a read of the table hands nobody a door.
 * The page that opens a link is `pages/PhotoSharePage.tsx` over `photoSharePage.ts`, and the function that answers it
 * is `supabase/functions/photo-share`. Since step 5 the link is handed out on the short host (`linkHandUrl`), whose
 * Worker answers a text with a card and bounces to that page. The link's token is made the way that function's shared
 * file makes one (`photoShareToken`), and the test holds the two together.
 */
import { countedLabel, pluralNoun } from '../batchWords'
import { JOB_PHOTO_SHARE_MAX, type ShareWay } from './jobPhotoShare'
import { photoSharePath } from './photoSharePage'
import { photoDayWords } from './jobPhotos'
import { photoLinkOrigin } from './photoLinkOrigin'

/** The random bytes behind one link. Sixteen bytes read as 22 letters, more than anyone could guess. */
export const JOB_PHOTO_LINK_BYTES = 16

/** How many days a link opens, as the table's default has it. The page says the day. */
export const JOB_PHOTO_LINK_DAYS = 30

/** A link's token from random bytes: letters, digits, `-` and `_`, with no padding. */
export function linkToken(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A digest's bytes as the lower-case hex the table keeps in `token_hash`. */
export function linkHashHex(digest: ArrayBuffer | Uint8Array): string {
  const bytes = digest instanceof Uint8Array ? digest : new Uint8Array(digest)
  let hex = ''
  for (const b of bytes) hex += b.toString(16).padStart(2, '0')
  return hex
}

/** The link's page on an origin: the address the app itself answers. */
export function linkUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}${photoSharePath(token)}`
}

/**
 * The address the second press hands out (step 5), given the origin that served the app. The production app hands
 * out the short host, `my.clickplumbing.com/ph/<link>`, which answers a text with a card and bounces to the page.
 * Any other origin hands out its own page (`photoLinkOrigin`).
 */
export function linkHandUrl(appOrigin: string, token: string): string {
  return linkUrl(photoLinkOrigin(appOrigin), token)
}

/** The photos one link can carry: those with an id on the job, the first ten, in the order they were given. */
export function linkSet(ids: ReadonlyArray<string>): { ids: string[]; heldOver: number } {
  const seen = new Set<string>()
  const clean = ids.filter((id) => id && !seen.has(id) && Boolean(seen.add(id)))
  return { ids: clean.slice(0, JOB_PHOTO_SHARE_MAX), heldOver: Math.max(0, clean.length - JOB_PHOTO_SHARE_MAX) }
}

/** The row a new link writes. The database fills in who made it, when, and the day it ends. */
export function linkRow(input: { tokenHash: string; jobId: string; photoIds: ReadonlyArray<string>; userId: string }): { token_hash: string; job_id: string; photo_ids: string[]; made_by: string } {
  return { token_hash: input.tokenHash, job_id: input.jobId, photo_ids: [...input.photoIds], made_by: input.userId }
}

/**
 * The first press: *Make a link to 2 photos*. It keeps its count while it is dead, and it is dead while it runs, with
 * nothing ready, and while it is held: at a secret site, or until the site has been checked.
 */
export function linkMakePress(input: { ready: number; busy: boolean; held: boolean }): { label: string; dead: boolean } {
  if (input.busy) return { label: 'Making the link…', dead: true }
  return { label: countedLabel('Make a link to', input.ready, 'photo'), dead: input.ready <= 0 || input.held }
}

/** The second press, with the link in hand: the phone's share sheet, or the clipboard at a desk. */
export function linkHandPress(way: ShareWay): string {
  return way === 'share' ? 'Share the link' : 'Copy the link'
}

/** What a link is, under the first press, before it is pressed. */
export function linkWayWords(count: number): string {
  return `One link opens ${count === 1 ? 'this photo' : `these ${count} photos`} on a small page, with no sign-in. It works for ${JOB_PHOTO_LINK_DAYS} days, and you can turn it off.`
}

/** Why no link is offered at a secret site (punch list #439): a link would go round the hold on what leaves it. */
export const JOB_PHOTO_LINK_SECRET_WORDS = 'This job’s site is kept secret, so its photos do not leave by a link or a share.'

/** What was held back from the link, one line each. */
export function linkHeldWords(heldOver: number): string[] {
  return heldOver > 0 ? [`${heldOver} more ${heldOver === 1 ? 'photo is' : 'photos are'} left out. One link carries ${JOB_PHOTO_SHARE_MAX} at most.`] : []
}

/** The words that travel with the link in a text or an email: the job's name and the count, never the address. */
export function linkShareText(input: { jobLabel: string; count: number; url: string }): string {
  const what = `${input.count} ${pluralNoun('photo', input.count)}`
  const job = input.jobLabel.trim()
  return `${job ? `${job}: ` : ''}${what}. ${input.url}`
}

/** After the second press: what happened, said once. */
export function linkHandedWords(way: ShareWay): string {
  return way === 'share' ? 'The link was handed to your phone. The job’s activity says so.' : 'The link is copied. Paste it into a text or an email.'
}

/** The line on the job's thread when a link is made. The link itself is never written there. */
export function linkThreadLine(shots: ReadonlyArray<{ description: string | null }>): string {
  if (shots.length === 0) return ''
  const head = `Made a link to ${shots.length} ${pluralNoun('photo', shots.length)}`
  const named = shots.map((s) => (s.description ?? '').trim().replace(/[.\s]+$/, '')).filter(Boolean)
  return named.length ? `${head}: ${named.join('; ')}` : head
}

/** The line on the job's thread when a link is turned off. */
export function linkCutThreadLine(count: number): string {
  return `Turned off a link to ${count} ${pluralNoun('photo', count)}`
}

/** One link a job gave out, as the table holds it. The link itself is not here: only its hash is kept. */
export type JobPhotoLinkRow = {
  id: string
  photo_ids: ReadonlyArray<string>
  made_by: string | null
  made_at: string
  ends_at: string
  cut_at: string | null
  opens: number
  last_opened_at: string | null
}

export type JobPhotoLinkState = 'live' | 'cut' | 'ended'

/** Whether a link still opens. A link turned off stays off, whatever its last day. */
export function linkState(row: Pick<JobPhotoLinkRow, 'ends_at' | 'cut_at'>, now: Date): JobPhotoLinkState {
  if (row.cut_at) return 'cut'
  const ends = Date.parse(row.ends_at)
  return Number.isFinite(ends) && ends > now.getTime() ? 'live' : 'ended'
}

/** One row of *Shared from this job*, its values apart from its words so the screen can draw them in place. */
export type JobPhotoLinkLine = {
  id: string
  state: JobPhotoLinkState
  /** How many photos the link opens. */
  photos: number
  /** The day it was made, in the company's calendar: *Dec 8*. */
  madeDay: string
  /** *Opened 3 times*, or *Not opened yet*. */
  opened: string
  /** *Turned off*, *Ended*, or nothing while it opens. */
  stateWords: string
  /** Whether **Turn the link off** is offered: only on a link that still opens. */
  canCut: boolean
}

export function linkLine(row: JobPhotoLinkRow, now: Date): JobPhotoLinkLine {
  const state = linkState(row, now)
  return {
    id: row.id,
    state,
    photos: row.photo_ids.length,
    madeDay: photoDayWords(row.made_at),
    opened: row.opens > 0 ? `Opened ${row.opens} ${row.opens === 1 ? 'time' : 'times'}` : 'Not opened yet',
    stateWords: state === 'cut' ? 'Turned off' : state === 'ended' ? 'Ended' : '',
    canCut: state === 'live',
  }
}

/** The list's rows: the links that still open first, then the rest, each newest first. */
export function linkLines(rows: ReadonlyArray<JobPhotoLinkRow>, now: Date): JobPhotoLinkLine[] {
  const newest = [...rows].sort((a, b) => b.made_at.localeCompare(a.made_at))
  const lines = newest.map((r) => linkLine(r, now))
  return [...lines.filter((l) => l.state === 'live'), ...lines.filter((l) => l.state !== 'live')]
}

export const JOB_PHOTO_LINK_WORDS = {
  listTitle: 'Shared from this job',
  cut: 'Turn the link off',
  cutConfirmTitle: 'Turn this link off?',
  cutConfirmLabel: 'Turn the link off',
  notCut: 'The link was not turned off.',
  notRead: 'The links did not read.',
  /** The read of the site failed, so nothing is offered: a secret site must not leak by a read that was lost. */
  siteUnread: 'This job’s site could not be checked, so its photos are not offered to share. Close the line and add again to retry.',
  cutConfirmBody: 'Anyone who has the link sees a page that says it was turned off. A link turned off stays off.',
  /** Under a link just made. The table keeps its hash, so nobody can read the link back later. */
  shownOnce: 'This link is shown once. Share it or copy it now.',
  /** Only the person who made a link has it: the table keeps its hash. */
  noCopyWords: 'The link was shown once, when it was made. To send these photos again, make a new link.',
  notCopied: 'The link did not copy. Press and hold it to copy it yourself.',
} as const
