/**
 * The hold's first cut (punch list #439, the person's call of 2026-11-29: "Yes, build those"): a send that would tell
 * a supply house about a secret site says so first, when the house has not signed for the site, and offers **Send the
 * NDA**. It does not block. A price request and a job account email carry the job's name, its address and its
 * customer, and nothing held them for a company that had not signed.
 *
 * Pure. The reads are `siteHoldIo.ts`. A read that fails warns of nothing: the warning is a help, and never a hold.
 */
import { normalizeAddressKey } from '../developments/notInIt'

/** A site as a send knows it: the job's or the bid's address, and its development when it is in one. */
export type HoldSite = { address: string | null; developmentId: string | null }

/** The columns of a paper's row that say whose it is, where it stands and which site it names. */
export type HoldPaperRow = { party_contact_id: string | null; status: string | null; site_development_id?: string | null; site_address_key?: string | null }

export const SITE_HOLD_WORDS = {
  lead: 'This site is secret.',
  /** The send is not held: the person decides. */
  still: 'The send still goes if you press it.',
  /** The press, as the person named it. It opens the window that asks, for the companies that have not signed. */
  press: 'Send the NDA…',
  /** For whoever sends this and cannot send a paper: an estimator. */
  askOffice: 'Ask the office to send it.',
} as const

/** The contacts with a signed or a received paper that names this site: its development, or its address. */
export function signedContactsForSite(rows: ReadonlyArray<HoldPaperRow>, site: HoldSite): Set<string> {
  const key = normalizeAddressKey(site.address ?? '')
  const out = new Set<string>()
  for (const r of rows) {
    if (!r.party_contact_id || (r.status !== 'signed' && r.status !== 'received')) continue
    const forDevelopment = site.developmentId != null && r.site_development_id === site.developmentId
    const forAddress = key !== '' && r.site_address_key === key
    if (forDevelopment || forAddress) out.add(r.party_contact_id)
  }
  return out
}

/** The houses that have not signed: a house signs through any contact that is the house. */
export function unsignedForSite<T extends { id: string }>(houses: ReadonlyArray<T>, contactsByHouse: ReadonlyMap<string, ReadonlyArray<string>>, signed: ReadonlySet<string>): T[] {
  return houses.filter((h) => !(contactsByHouse.get(h.id) ?? []).some((c) => signed.has(c)))
}

const listed = (names: ReadonlyArray<string>): string => {
  if (names.length <= 3) return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
}

/** `Lone Star Pipe has not signed this site’s secrecy agreement.`, or a count with up to three names. '' with none. */
export function siteHoldWords(unsignedNames: ReadonlyArray<string>, total: number): string {
  const n = unsignedNames.length
  if (n === 0) return ''
  if (total <= 1) return `${unsignedNames[0]} has not signed this site’s secrecy agreement.`
  return `${n} of ${total} ${n === 1 ? 'has' : 'have'} not signed this site’s secrecy agreement. ${n === 1 ? 'It is' : 'They are'} ${listed(unsignedNames)}.`
}
