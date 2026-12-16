/**
 * Pick photos in the Job photos window's grid to share (punch list #501, step 4): the rules and the words of the
 * **Select** press, the ticks on the tiles and the bar that carries the two presses of steps 1 and 3. Pure.
 *
 * What takes a tick is what both presses can carry. A link holds `job_photo_notes` ids alone (the table's own check),
 * so a tick is for a photo added through this window: never a report's, a text's, a bid's or a file put in the Drive
 * folder by hand (`pickHold`, `other`). A photo that went as the camera made it may carry where it was taken, as on
 * the kept line (`jobPhotoShare.ts`), so it takes no tick either (`raw`). The grid keeps no word for *shrunk*, so the
 * rule reads the two sizes the row keeps: a shot the phone shrank is never the size it came in.
 *
 * No more than `JOB_PHOTO_SHARE_MAX` are picked at once, the count one press hands over and one link holds.
 */
import { pluralNoun } from '../batchWords'
import { JOB_PHOTO_WORDS, type JobPhotoGridItem } from './jobPhotoNotes'
import { JOB_PHOTO_SHARE_MAX, type AddedShot } from './jobPhotoShare'

/** Why a tile takes no tick: it is not a photo added in this window, or it went as the camera made it. */
export type PickHold = 'other' | 'raw'

/** What a tick reads of a tile. */
export type PickItem = Pick<JobPhotoGridItem, 'hand' | 'fromBid'> & { row: Pick<JobPhotoGridItem['row'], 'id' | 'source' | 'bytes' | 'original_bytes' | 'caption' | 'stage_name'> }

/** Why a tile takes no tick, or null when it takes one. */
export function pickHold(item: PickItem): PickHold | null {
  if (item.hand || item.fromBid || item.row.source !== 'job') return 'other'
  const { bytes, original_bytes: came } = item.row
  return bytes > 0 && came > 0 && bytes !== came ? null : 'raw'
}

/** How many tiles of each kind take no tick. */
export function pickHolds(items: ReadonlyArray<PickItem>): { other: number; raw: number; pickable: number } {
  let other = 0
  let raw = 0
  for (const it of items) {
    const why = pickHold(it)
    if (why === 'other') other += 1
    else if (why === 'raw') raw += 1
  }
  return { other, raw, pickable: items.length - other - raw }
}

/** A press on a tile: it takes the tick off, or puts one on while there is room. `full` says a tick was refused. */
export function pickToggle(picked: ReadonlyArray<string>, id: string): { picked: string[]; full: boolean } {
  if (picked.includes(id)) return { picked: picked.filter((p) => p !== id), full: false }
  if (picked.length >= JOB_PHOTO_SHARE_MAX) return { picked: [...picked], full: true }
  return { picked: [...picked, id], full: false }
}

/** The picks that are still on the screen's list and still take a tick, in the order they were picked. */
export function pickStanding(picked: ReadonlyArray<string>, items: ReadonlyArray<PickItem>): string[] {
  const ok = new Set(items.filter((it) => pickHold(it) === null).map((it) => it.row.id))
  return picked.filter((id) => ok.has(id))
}

/** A photo's own words, as they travel: never the stage's name, and never the words that stand in for none. */
export function pickOwnWords(row: Pick<JobPhotoGridItem['row'], 'caption' | 'stage_name'>): string {
  const words = (row.caption ?? '').trim()
  if (!words || words === (row.stage_name ?? '').trim() || words === JOB_PHOTO_WORDS.plainCaption) return ''
  return words
}

/** The picked photos as the two presses read them, in the order they were picked. */
export function pickedShots(picked: ReadonlyArray<string>, items: ReadonlyArray<PickItem>): AddedShot[] {
  const byId = new Map(items.map((it) => [it.row.id, it]))
  const out: AddedShot[] = []
  for (const id of picked) {
    const it = byId.get(id)
    if (it && pickHold(it) === null) out.push({ id, description: pickOwnWords(it.row), shrunk: true })
  }
  return out
}

/** The bar's head: how many are picked, and how many go at once. */
export function pickHead(count: number): string {
  if (count <= 0) return `Tick the photos to share. Up to ${JOB_PHOTO_SHARE_MAX} go at once.`
  if (count >= JOB_PHOTO_SHARE_MAX) return `${count} photos picked. That is the most that go at once.`
  return `${count} ${pluralNoun('photo', count)} picked. Up to ${JOB_PHOTO_SHARE_MAX} go at once.`
}

/** Said once a tick is refused: the bar is full. */
export const PICK_FULL_WORDS = `${JOB_PHOTO_SHARE_MAX} go at once. Untick one to pick another.`

/** Why some tiles take no tick, one line a reason. Empty when every tile takes one. */
export function pickHoldWords(holds: { other: number; raw: number }): string[] {
  const out: string[] = []
  if (holds.other > 0) out.push(`${holds.other} ${pluralNoun('photo', holds.other)} cannot be picked. ${holds.other === 1 ? 'It' : 'They'} came from a report, a text, a bid or the Drive folder.`)
  if (holds.raw > 0) out.push(`${holds.raw} ${pluralNoun('photo', holds.raw)} cannot be picked. The phone could not shrink ${holds.raw === 1 ? 'it' : 'them'}, so ${holds.raw === 1 ? 'it' : 'they'} may carry where ${holds.raw === 1 ? 'it was' : 'they were'} taken.`)
  return out
}

/**
 * What the bar says of the picked photos' pictures, which are read as each tick lands so the share press hands over
 * files already in hand: how many are still being read, and how many did not read. A photo that did not read is not in
 * hand, so the share press leaves it out. A link holds the photo's id alone and the link's page reads the picture for
 * itself, so the link press still counts it: `link` says that press stands, and the words then say a link is the way
 * (finding 1077: the bar said *left out of the share* beside a link press that carried the photo).
 */
export function pickReadWords(input: { reading: number; notRead: number; link?: boolean }): string[] {
  const out: string[] = []
  if (input.reading > 0) out.push(`Reading ${input.reading} ${pluralNoun('photo', input.reading)}…`)
  if (input.notRead > 0) {
    const one = input.notRead === 1
    const head = `${input.notRead} ${pluralNoun('photo', input.notRead)} did not read here`
    const way = input.link ? `so only a link can send ${one ? 'it' : 'them'}` : `so ${one ? 'it is' : 'they are'} left out`
    out.push(`${head}, ${way}. ${one ? 'It is' : 'They are'} on the job.`)
  }
  return out
}

/** What a tile says to a screen reader while the ticks are on. */
export function pickTileLabel(input: { words: string; who: string; picked: boolean; hold: PickHold | null }): string {
  const head = `${input.words} · ${input.who}`
  if (input.hold) return `${head}: cannot be picked`
  return input.picked ? `${head}: picked, press to untick` : `${head}: press to pick`
}

export const JOB_PHOTO_PICK_WORDS = {
  /** Turns the ticks on. */
  select: 'Select',
  /** Turns the ticks off and lets the picks go. */
  done: 'Done picking',
  /** The press on one open photo: it turns the ticks on with that photo picked. */
  shareOne: 'Share this photo',
} as const
