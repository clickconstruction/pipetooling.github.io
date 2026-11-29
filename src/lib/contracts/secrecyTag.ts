/**
 * **Secrecy agreement**, the tick on a Contract library entry (punch list #439, the person's call of 2026-11-28).
 *
 * A site's secrecy panel listed every paper with words, a lien waiver and a W-9 among them, and any could be picked
 * as the paper a secret site makes people sign. The office now says which papers are secrecy agreements, in the
 * library's own Add and Edit windows. The tick is one tag on the entry, `secrecy`, in the `tags` the entry has always
 * had, so nothing is new in the database. The Tags box keeps every other tag and never shows this one: the tick is
 * its only door, so the two cannot disagree.
 *
 * A customer's contract cannot be a site's paper, so the tick is not offered on one and the tag comes off it.
 */

/** The tag that means it. Lower case, as the library's tags are typed. */
export const SECRECY_TAG = 'secrecy'

export const SECRECY_TICK_WORDS = {
  label: 'Secrecy agreement',
  /** Under the tick: what it is for, in one sentence. */
  hint: 'Tick this on a paper a secret site can ask its people to sign.',
  /** The chip on the entry's row. */
  chip: 'Secrecy agreement',
} as const

const isTheTag = (tag: string): boolean => tag.trim().toLowerCase() === SECRECY_TAG

/** True when the entry carries the tick. Typed by hand in any case, it still counts. */
export function isSecrecyPaper(tags: readonly string[] | null | undefined): boolean {
  return (tags ?? []).some(isTheTag)
}

/** The entry's other tags, for the Tags box and the row's chips. */
export function tagsWithoutSecrecy(tags: readonly string[] | null | undefined): string[] {
  return (tags ?? []).filter((t) => !isTheTag(t))
}

/** The tick is offered on a paper for staff or for subs, never on a customer's contract. */
export function canBeSecrecyPaper(audience: string | null | undefined): boolean {
  return audience !== 'customer'
}

/**
 * The tags to save: what the Tags box holds, without the tag typed there by hand, and the tag first when the tick is
 * on and the paper can carry it.
 */
export function tagsForSave(typed: readonly string[], ticked: boolean, audience: string | null | undefined): string[] {
  const rest = tagsWithoutSecrecy(typed)
  return ticked && canBeSecrecyPaper(audience) ? [SECRECY_TAG, ...rest] : rest
}
