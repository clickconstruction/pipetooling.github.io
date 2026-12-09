/**
 * Send a job's photos to its customer from the Job photos window (punch list #501, step 6a): the rules and the words
 * of the office's press **Send 2 photos to a contact…**. Pure.
 *
 * The press opens the send window the office already uses in Messages (`SendWindow`), to the job's customer, tied to
 * the job. Nothing goes until that window's own *Send as …*.
 *
 * - **Who.** The office team alone, the people `quo-send` and `messages-email` let send (`jobBoxOffered`, the client's
 *   copy of `gc_office_team()`). Anyone else is offered no press.
 * - **A secret site.** Neither function checks secrecy, so the press does: it is not drawn at a secret site, nor when
 *   the site could not be checked, and the link press over it says why in its own words.
 * - **Which photos.** The set one link carries (`linkSet`): shrunk photos, ten at most.
 * - **A text** carries one link to the photos, the same link the link press makes. Its row is written inside the send
 *   press, never by a window that only opened (`SendWindow`'s `textLinks.before`).
 * - **An email** carries each photo already filed in Drive, by its Drive id and under a plain name (`shareFileName`),
 *   never the Drive file's own name, which carries the taker's. A photo not filed yet is left off with its reason and
 *   the rest go. A photo's bytes are never sent from here: `messages-email` would file a second copy in the job's
 *   Drive. Step 6b gives the function a way to read an unfiled photo.
 *
 * The io is `jobPhotoSendIo.ts`; the press is `components/photos/JobPhotosSendPress.tsx`.
 */
import { countedLabel, pluralNoun } from '../batchWords'
import type { UserRole } from '../../types/userRole'
import { jobBoxOffered } from '../messages/jobBox'
import type { ReplyFile } from '../messages/replyFiles'
import type { LinkLine } from '../messages/textOut'
import { JOB_PHOTO_LINK_DAYS, linkSet } from './jobPhotoLink'
import { shareFileName, type AddedShot } from './jobPhotoShare'

/** What the window read of the job's site, as the link press reads it. */
export type SendSite = 'reading' | 'open' | 'secret' | 'unread'

/** Who is offered the press: the office team, who write to a customer everywhere in Messages. */
export function sendOffered(role: UserRole | null | undefined): boolean {
  return jobBoxOffered(role)
}

/**
 * Whether the press is drawn at all. Not for anyone outside the office, and not where nothing may leave the site: a
 * secret site, or one whose check failed. The link press says why there, once, for both.
 */
export function sendShown(input: { role: UserRole | null | undefined; site: SendSite }): boolean {
  return sendOffered(input.role) && input.site !== 'secret' && input.site !== 'unread'
}

/** The photos the press carries, in the order given: the set one link holds. */
export function sendSet<T extends AddedShot>(shots: ReadonlyArray<T>): T[] {
  const clean = shots.filter((s) => s.shrunk)
  const byId = new Map(clean.map((s) => [s.id, s]))
  return linkSet(clean.map((s) => s.id)).ids.flatMap((id) => {
    const shot = byId.get(id)
    return shot ? [shot] : []
  })
}

/**
 * The press: *Send 2 photos to a contact…*. It keeps its count while it is dead, and it is dead while it runs, with
 * nothing ready, and while it is held: until the site has been checked, or with nobody signed in.
 */
export function sendPress(input: { ready: number; busy: boolean; held: boolean }): { label: string; dead: boolean } {
  if (input.busy) return { label: JOB_PHOTO_SEND_WORDS.opening, dead: true }
  return { label: `${countedLabel('Send', input.ready, 'photo')} to a contact…`, dead: input.ready <= 0 || input.held }
}

/** A photo's words with no full stop of their own, so the message reads as sentences. */
function sentence(words: string): string {
  return words.trim().replace(/[.\s]+$/, '')
}

/**
 * The words the send window opens with: how many photos, the job's short name, then each photo's own words. Never the
 * address, and never who took them. The person can change them before anything goes.
 */
export function sendWords(input: { jobLabel: string; shots: ReadonlyArray<Pick<AddedShot, 'description'>> }): string {
  const count = input.shots.length
  const job = input.jobLabel.trim() || 'your job'
  const head = `Here ${count === 1 ? 'is 1 photo' : `are ${count} photos`} from ${job}.`
  const words = input.shots.map((s) => sentence(s.description)).filter(Boolean)
  return words.length ? `${head} ${words.join('. ')}.` : head
}

/** The line a text carries under the words, the link last so a phone turns it into a press. */
export function sendTextLink(url: string, count: number): LinkLine {
  return { text: count === 1 ? 'Open it here: ' : 'Open them here: ', link: url }
}

/** Under the phone in the send window: what the line under the words is. */
export function sendTextNote(count: number): string {
  return `A text cannot carry a picture. This one carries one link to ${count === 1 ? 'this photo' : `these ${count} photos`}. The link works for ${JOB_PHOTO_LINK_DAYS} days, and you can turn it off.`
}

/** Where one photo stands in Drive, as `job_photo_notes` keeps it. */
export interface SendFiledRow {
  id: string
  drive_file_id: string | null
  bytes: number | null
  fail_why: string | null
}

/** Why a photo is left off an email: the sweep has not filed it yet, or there is no file in Drive to attach. */
export type EmailHold = 'filing' | 'stuck'

/** Why a photo is left off an email, or null when it goes. A row that was not read counts as not filed yet. */
export function emailHold(row: SendFiledRow | undefined): EmailHold | null {
  if (!row) return 'filing'
  if (row.drive_file_id && (row.bytes ?? 0) > 0) return null
  // A filing that failed, or a filed photo whose size the app does not know, cannot be promised to fit an email.
  return row.drive_file_id || row.fail_why ? 'stuck' : 'filing'
}

export interface SendEmailSet {
  /** The photos an email carries, as the send window takes a job's Drive file, each under its plain name. */
  files: ReplyFile[]
  /** Photos left off since the sweep has not filed them yet. */
  filing: number
  /** Photos left off since Drive holds no file the app can attach. */
  stuck: number
}

/**
 * What an email carries and what it leaves off. A filed photo goes by its Drive id (`drive:<id>`, the one list's key
 * for a Drive file), so the function reads it where it lives and files nothing again. Its name is the plain one a
 * share gives, numbered among the photos that go.
 */
export function sendEmailSet(input: { jobLabel: string; shots: ReadonlyArray<Pick<AddedShot, 'id'>>; filed: ReadonlyArray<SendFiledRow> }): SendEmailSet {
  const byId = new Map(input.filed.map((r) => [r.id, r]))
  const ready: SendFiledRow[] = []
  let filing = 0
  let stuck = 0
  for (const s of input.shots) {
    const row = byId.get(s.id)
    const hold = emailHold(row)
    if (hold === 'filing') filing += 1
    else if (hold === 'stuck') stuck += 1
    else if (row) ready.push(row)
  }
  const files: ReplyFile[] = ready.map((row, i) => ({
    draft: { key: `drive:${row.drive_file_id}`, name: shareFileName(input.jobLabel, i, ready.length), bytes: row.bytes, kind: 'image', from: 'job', planSet: false, portalPage: null },
    job: null,
    device: null,
  }))
  return { files, filing, stuck }
}

/** What an email leaves off, one line a reason. Empty when every photo goes. */
export function sendEmailHeldWords(set: Pick<SendEmailSet, 'filing' | 'stuck'>): string[] {
  const out: string[] = []
  const { filing, stuck } = set
  if (filing > 0) out.push(`${filing} ${pluralNoun('photo', filing)} ${filing === 1 ? 'is' : 'are'} still being filed, so ${filing === 1 ? 'it is' : 'they are'} left off this email. ${filing === 1 ? 'It is' : 'They are'} ready within about five minutes.`)
  if (stuck > 0) out.push(`${stuck} ${pluralNoun('photo', stuck)} ${stuck === 1 ? 'is' : 'are'} left off this email, since the app cannot attach ${stuck === 1 ? 'it' : 'them'} from Drive. A text carries ${stuck === 1 ? 'it' : 'them'} by the link.`)
  return out
}

/** Why no email can go at all: none of the photos is ready for one. Null when at least one goes. */
export function sendEmailStop(set: Pick<SendEmailSet, 'files'>): string | null {
  return set.files.length > 0 ? null : 'No photo can go on this email, so it is not sent. Send a text, which carries every photo by the link.'
}

/**
 * The kind the send window opens on. An email carries the pictures themselves, so it is first when they have an
 * address and a photo is ready for one. Otherwise a text, which carries every photo by the link.
 */
export function sendOpensOn(input: { hasNumber: boolean; hasEmail: boolean; emailReady: number }): 'text' | 'email' {
  if (input.hasEmail && input.emailReady > 0) return 'email'
  return input.hasNumber || !input.hasEmail ? 'text' : 'email'
}

/** After the send window's send: what went and to whom, said once. `count` is what that kind carried. */
export function sendDoneWords(kind: 'text' | 'email', name: string, count: number): string {
  const photos = `${count} ${pluralNoun('photo', count)}`
  const who = name.trim() || 'the customer'
  return kind === 'text' ? `The text went to ${who} with a link to ${photos}. It is on the job’s thread.` : `The email went to ${who} with ${photos}. It is on the job’s thread.`
}

export const JOB_PHOTO_SEND_WORDS = {
  /** While the job's customer and their messages are read. */
  opening: 'Opening their messages…',
  /** A job with no customer: said in place of the window, with the next press named. */
  noCustomer: 'This job has no customer yet. Add one in Edit Job to send them photos.',
  /** The read's fallback, when the failure names no reason of its own. */
  notOpened: 'Their messages could not be opened.',
  /** Over the box of words, once the window has been opened and closed. */
  wordsLabel: 'The words that go with the photos',
  /** Why the press is dead over an empty box. */
  blank: 'Type a line to go with the photos.',
} as const
