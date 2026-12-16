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
 *
 * **Who signs it**, the choice beside the tick (punch list #457, call 11, Taunya's pick of 2026-12-01). Secrecy is
 * three papers, and nothing said which one a ticked entry is. The choice is one more tag of the app's own beside the
 * tick's, so again nothing is new in the database, and the Tags box never shows it either. A ticked paper nobody has
 * chosen for reads *Not said yet* and is treated as it always was. Nothing reads the choice yet but the library.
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

/** Who signs a paper ticked as a secrecy agreement: everyone once, our own people at a site, or an outside company at a site. */
export type SecrecyWho = 'everyone' | 'own' | 'outside'

/** The three, in the order the choice lists them. */
export const SECRECY_WHO: ReadonlyArray<SecrecyWho> = ['everyone', 'own', 'outside']

/** The tag that says each. Lower case, as the library's tags are typed. */
export const SECRECY_WHO_TAGS: Record<SecrecyWho, string> = {
  everyone: 'secrecy-everyone',
  own: 'secrecy-own-people',
  outside: 'secrecy-outside-company',
}

export const SECRECY_WHO_WORDS = {
  label: 'Who signs it',
  /** Under the choice: what it is for, in one sentence. */
  hint: 'Say who this paper is for, so the three secrecy papers can be told apart.',
  /** A ticked paper nobody has chosen for. */
  unsaid: 'Not said yet',
  options: {
    everyone: 'Everyone on the team, once',
    own: 'Our own people at a site',
    outside: 'An outside company at a site',
  } satisfies Record<SecrecyWho, string>,
  /** The chip on the entry's row, beside the tick's own. */
  chip: {
    everyone: 'Everyone signs it once',
    own: 'Our own people sign it at a site',
    outside: 'An outside company signs it at a site',
  } satisfies Record<SecrecyWho, string>,
} as const

const tagOf = (tag: string): string => tag.trim().toLowerCase()
const isTheTag = (tag: string): boolean => tagOf(tag) === SECRECY_TAG
const whoOfTag = (tag: string): SecrecyWho | null => SECRECY_WHO.find((who) => SECRECY_WHO_TAGS[who] === tagOf(tag)) ?? null

/** True when the entry carries the tick. Typed by hand in any case, it still counts. */
export function isSecrecyPaper(tags: readonly string[] | null | undefined): boolean {
  return (tags ?? []).some(isTheTag)
}

/**
 * Who signs the entry, as its tags say. Null when the entry is not ticked, and when nobody has chosen. Two such tags,
 * typed by hand, read as the first of the three.
 */
export function secrecyWho(tags: readonly string[] | null | undefined): SecrecyWho | null {
  if (!isSecrecyPaper(tags)) return null
  const said = (tags ?? []).map(whoOfTag)
  return SECRECY_WHO.find((who) => said.includes(who)) ?? null
}

/** The choice as a form's box holds it: one of the three, or nothing for *Not said yet*. */
export function parseSecrecyWho(value: string | null | undefined): SecrecyWho | null {
  return SECRECY_WHO.find((who) => who === value) ?? null
}

/** The entry's other tags, for the Tags box and the row's chips: never the tick's tag, never the choice's. */
export function tagsWithoutSecrecy(tags: readonly string[] | null | undefined): string[] {
  return (tags ?? []).filter((t) => !isTheTag(t) && whoOfTag(t) == null)
}

/** The tick is offered on a paper for staff or for subs, never on a customer's contract. */
export function canBeSecrecyPaper(audience: string | null | undefined): boolean {
  return audience !== 'customer'
}

/**
 * The tags to save: what the Tags box holds, without the tag typed there by hand, and the tag first when the tick is
 * on and the paper can carry it. The choice's tag follows the tick's, and never stands without it.
 */
export function tagsForSave(typed: readonly string[], ticked: boolean, audience: string | null | undefined, who: SecrecyWho | null = null): string[] {
  const rest = tagsWithoutSecrecy(typed)
  if (!ticked || !canBeSecrecyPaper(audience)) return rest
  return who ? [SECRECY_TAG, SECRECY_WHO_TAGS[who], ...rest] : [SECRECY_TAG, ...rest]
}
