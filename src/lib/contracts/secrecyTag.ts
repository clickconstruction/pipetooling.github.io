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
 * **Who signs it** (punch list #457, call 11, the owner's answer of 2026-11-30). The company's secrecy papers are
 * three: a base agreement everyone signs once, a read-in our own people sign for a site, and a vendor's paper an
 * outside company signs for a site. A site's panel has to tell them apart, so a ticked entry says who signs it, one
 * choice of three beside the tick. The choice is one more tag, `secrecy-signs:<who>`, kept beside the tick's own and
 * out of the Tags box like it. A ticked entry with no choice yet is offered wherever it was before the choice existed.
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

/** Who signs a paper ticked **Secrecy agreement**. */
export type SecrecySigner = 'everyone' | 'site-people' | 'site-company'

/** The three, in the order the form offers them: the base, the read-in, the vendor's paper. */
export const SECRECY_SIGNERS: readonly SecrecySigner[] = ['everyone', 'site-people', 'site-company']

const SIGNER_TAG_PREFIX = 'secrecy-signs:'

export const SECRECY_SIGNER_WORDS = {
  /** Over the three choices, under the tick. */
  legend: 'Who signs it',
  labels: {
    everyone: 'Everyone on the team, once',
    'site-people': 'Our own people at a site',
    'site-company': 'An outside company at a site',
  } as Record<SecrecySigner, string>,
  /** Under each choice: which of the three papers it is, and what the app does with it. */
  says: {
    everyone: 'The base agreement. A person signs it one time, before any site’s paper.',
    'site-people': 'The read-in. A secret site asks its own people to sign it.',
    'site-company': 'The vendor’s paper. It is sent to a company for one site.',
  } as Record<SecrecySigner, string>,
  /** The chip on the entry's row, after the tick's own words. */
  chips: {
    everyone: 'Secrecy agreement · everyone, once',
    'site-people': 'Secrecy agreement · our people at a site',
    'site-company': 'Secrecy agreement · a company at a site',
  } as Record<SecrecySigner, string>,
  /** Beside a ticked entry with no choice yet, in the form. */
  notChosen: 'Not chosen yet. Until it is, a site offers this paper to its own people and to outside companies.',
} as const

const isTheTag = (tag: string): boolean => tag.trim().toLowerCase() === SECRECY_TAG
const signerOfTag = (tag: string): SecrecySigner | null => {
  const t = tag.trim().toLowerCase()
  if (!t.startsWith(SIGNER_TAG_PREFIX)) return null
  const who = t.slice(SIGNER_TAG_PREFIX.length)
  return SECRECY_SIGNERS.find((s) => s === who) ?? null
}
/** Any tag of the choice's shape, a mistyped one too: none belongs in the Tags box. */
const isSignerTag = (tag: string): boolean => tag.trim().toLowerCase().startsWith(SIGNER_TAG_PREFIX)

/** The tag that says who signs. */
export function secrecySignerTag(signer: SecrecySigner): string {
  return `${SIGNER_TAG_PREFIX}${signer}`
}

/** Who signs a ticked entry, or null when it is not ticked or no choice was made. The first choice kept wins. */
export function secrecySignerOf(tags: readonly string[] | null | undefined): SecrecySigner | null {
  if (!isSecrecyPaper(tags)) return null
  for (const tag of tags ?? []) {
    const signer = signerOfTag(tag)
    if (signer) return signer
  }
  return null
}

/** The chip a ticked entry's row carries: the tick's words, with who signs once that is chosen. Null when not ticked. */
export function secrecyChip(tags: readonly string[] | null | undefined): string | null {
  if (!isSecrecyPaper(tags)) return null
  const signer = secrecySignerOf(tags)
  return signer ? SECRECY_SIGNER_WORDS.chips[signer] : SECRECY_TICK_WORDS.chip
}

/**
 * True when a ticked entry is one a site offers for `signer`: the entry says so, or says nothing yet. An entry with no
 * choice keeps every place it had, so nothing leaves a list the day the choice ships.
 */
export function secrecyPaperIsFor(tags: readonly string[] | null | undefined, signer: SecrecySigner): boolean {
  if (!isSecrecyPaper(tags)) return false
  const chosen = secrecySignerOf(tags)
  if (chosen == null) return signer !== 'everyone'
  return chosen === signer
}

/** True when the entry carries the tick. Typed by hand in any case, it still counts. */
export function isSecrecyPaper(tags: readonly string[] | null | undefined): boolean {
  return (tags ?? []).some(isTheTag)
}

/** The entry's other tags, for the Tags box and the row's chips. */
export function tagsWithoutSecrecy(tags: readonly string[] | null | undefined): string[] {
  return (tags ?? []).filter((t) => !isTheTag(t) && !isSignerTag(t))
}

/** The tick is offered on a paper for staff or for subs, never on a customer's contract. */
export function canBeSecrecyPaper(audience: string | null | undefined): boolean {
  return audience !== 'customer'
}

/**
 * The tags to save: what the Tags box holds, without the tag typed there by hand, and the tag first when the tick is
 * on and the paper can carry it, with who signs right after it once that is chosen. With the tick off the choice goes
 * too.
 */
export function tagsForSave(typed: readonly string[], ticked: boolean, audience: string | null | undefined, signer: SecrecySigner | null = null): string[] {
  const rest = tagsWithoutSecrecy(typed)
  if (!ticked || !canBeSecrecyPaper(audience)) return rest
  return signer ? [SECRECY_TAG, secrecySignerTag(signer), ...rest] : [SECRECY_TAG, ...rest]
}
