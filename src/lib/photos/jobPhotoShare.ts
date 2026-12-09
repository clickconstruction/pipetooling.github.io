/**
 * Share the photos you just added (punch list #501, step 1): the rules and the words of the line the Job photos window
 * keeps after its add press, in place of a toast that is gone in a moment. Pure.
 *
 * The line reads *2 photos added to the job* with one press beside it. On a phone the press hands the pictures and one
 * line of words to the phone's own share sheet, where the person picks Messages or Mail and their own contact, so the
 * pictures go as pictures. The app's own texts carry no picture (`lib/documents/outgoing.ts`). At a desk, where no
 * share sheet takes a file, the press reads *Download 2 photos*.
 *
 * What goes is what is clean (`shareSet`): a shot the phone could not shrink goes as the camera made it and may carry
 * where it was taken, so it is left out and the line says so; no more than `JOB_PHOTO_SHARE_MAX` go at once, since a
 * carrier caps a picture message. What travels with the pictures is the job's short name and each photo's own words:
 * never the address, and never the taker's name, which the Drive file's name carries (`shareFileName`).
 *
 * The browser's half is `jobPhotoShareIo.ts`; the line is `components/photos/JobPhotosAddedLine.tsx`.
 */
import { countedLabel, pluralNoun } from '../batchWords'

/** How many pictures one press hands over. */
export const JOB_PHOTO_SHARE_MAX = 10

/** A photo the add press just landed, as the line keeps it. */
export interface AddedShot {
  id: string
  /** The words typed under it, trimmed. Empty when none. */
  description: string
  /** False when the browser could not decode the shot, so it went as the camera made it. */
  shrunk: boolean
}

/** How the pictures leave: the phone's share sheet, or a desk's download. */
export type ShareWay = 'share' | 'download'

export interface ShareSet<T extends AddedShot> {
  /** The shots the press hands over, in the order they were added. */
  ready: T[]
  /** Shots left out since they were not shrunk. */
  heldRaw: number
  /** Shots left out past the cap. */
  heldOver: number
}

/** What the press acts on, and what it holds with the reason. */
export function shareSet<T extends AddedShot>(shots: ReadonlyArray<T>): ShareSet<T> {
  const clean = shots.filter((s) => s.shrunk)
  const ready = clean.slice(0, JOB_PHOTO_SHARE_MAX)
  return { ready, heldRaw: shots.length - clean.length, heldOver: clean.length - ready.length }
}

/** The line's head, in the words the toast had: *2 photos added to the job*. */
export function addedLineHead(added: number): string {
  return `${added} ${pluralNoun('photo', added)} added to the job`
}

/** The press: *Share 2 photos* on a phone, *Download 2 photos* at a desk; dead while it runs and when nothing is ready. */
export function sharePress(input: { ready: number; way: ShareWay; busy: boolean }): { label: string; dead: boolean } {
  const verb = input.way === 'share' ? 'Share' : 'Download'
  if (input.busy) return { label: input.way === 'share' ? 'Sharing…' : 'Downloading…', dead: true }
  return { label: countedLabel(verb, input.ready, 'photo'), dead: input.ready <= 0 }
}

/** What the press does, under it, before it is pressed. */
export function shareWayWords(way: ShareWay): string {
  return way === 'share' ? 'Your phone asks who gets them. They go as pictures, from your own number or mail.' : 'They land in Downloads, ready to attach to an email.'
}

/** What was held, each with its reason. Empty when everything goes. */
export function shareHeldWords(set: Pick<ShareSet<AddedShot>, 'heldRaw' | 'heldOver'>): string[] {
  const out: string[] = []
  if (set.heldRaw > 0) out.push(`${set.heldRaw} ${pluralNoun('photo', set.heldRaw)} ${set.heldRaw === 1 ? 'is' : 'are'} left out. The phone could not shrink ${set.heldRaw === 1 ? 'it' : 'them'}, so ${set.heldRaw === 1 ? 'it' : 'they'} may carry where ${set.heldRaw === 1 ? 'it was' : 'they were'} taken.`)
  if (set.heldOver > 0) out.push(`${JOB_PHOTO_SHARE_MAX} go at once. The other ${set.heldOver} ${set.heldOver === 1 ? 'is' : 'are'} on the job.`)
  return out
}

/** A photo's words with no full stop of their own, so the text reads as sentences. */
function sentence(words: string): string {
  return words.trim().replace(/[.\s]+$/, '')
}

/**
 * The one line that travels with the pictures: the job's short name, then each photo's own words. A set with no words
 * says how many. The address is not in it.
 */
export function shareText(input: { jobLabel: string; shots: ReadonlyArray<Pick<AddedShot, 'description'>> }): string {
  const job = input.jobLabel.trim() || 'Job photos'
  const words = input.shots.map((s) => sentence(s.description)).filter(Boolean)
  if (words.length === 0) return `${job}: ${input.shots.length} ${pluralNoun('photo', input.shots.length)}`
  return `${job}: ${words.join('. ')}.`
}

/** A shared file's name: the job's short name and its place in the set. Never the taker's name. */
export function shareFileName(jobLabel: string, index: number, count: number): string {
  const slug = jobLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `${slug || 'job'}-photo${count > 1 ? `-${index + 1}` : ''}.jpg`
}

/** The line on the job's thread, so the office reads that photos left and which ones. The app cannot see who got them. */
export function sharedThreadLine(way: ShareWay, shots: ReadonlyArray<Pick<AddedShot, 'description'>>): string {
  if (shots.length === 0) return ''
  const head = way === 'share' ? `Shared ${shots.length} ${pluralNoun('photo', shots.length)} from the phone` : `Downloaded ${shots.length} ${pluralNoun('photo', shots.length)}`
  const named = shots.map((s) => sentence(s.description)).filter(Boolean)
  return named.length ? `${head}: ${named.join('; ')}` : head
}

/** The line's words after the press ran: what went, said once. */
export function sharedDoneWords(way: ShareWay, count: number): string {
  return way === 'share' ? `${count} ${pluralNoun('photo', count)} handed to your phone. The job’s activity says so.` : `${count} ${pluralNoun('photo', count)} ${count === 1 ? 'is' : 'are'} in Downloads. The job’s activity says so.`
}

export const JOB_PHOTO_SHARE_WORDS = {
  /** Lets the line go. The photos stay on the job. */
  notNow: 'Not now',
  refused: 'The phone did not open its share sheet.',
  noBytes: 'The photos were let go before they could be shared. They are on the job.',
} as const
