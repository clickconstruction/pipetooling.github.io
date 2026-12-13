/**
 * The guard of the site's second public door (punch list #499, PR 2): a vendor applies. The pure half, read before
 * anything is written, as `siteAskGuard.ts` is for a visitor's ask.
 *
 * The vendor's public step is four boxes: the company, its trade, a name, and an email address (a phone is extra,
 * pick 499-N). No file goes through it. The door makes one company on Trade partners, not vetted yet, and mails that
 * company's portal link to the address, where the license, the insurance certificate and the references go. The
 * door's answer never carries the link.
 *
 * Dependency-free but for `siteAskGuard.ts`, on purpose: `src/lib/siteVendorGuard.test.ts` imports it straight into
 * the app's tsc program, so nothing here may reach for a Deno URL import. The app's trade words are handed in.
 */
import { SITE_ASK_DOOR_PER_DAY, SITE_ASK_EMAIL, SITE_ASK_HIDDEN_BOX, SITE_ASK_PER_DAY, SITE_ASK_PER_HOUR, siteAskPhone, siteAskText, type SiteAskCounts } from './siteAskGuard.ts'

/** The hidden box is the ask's own: one name on both of the site's forms. */
export const SITE_VENDOR_HIDDEN_BOX = SITE_ASK_HIDDEN_BOX

/** How long each kept word may be. Longer is cut, never refused. */
export const SITE_VENDOR_CAPS = { company: 160, trade: 80, name: 120, email: 200, phone: 40 } as const

/**
 * The limit is the ask's numbers (pick 499-P), counted apart: an application never uses up a visitor's asks, and an
 * ask never uses up a vendor's.
 */
export const SITE_VENDOR_PER_HOUR = SITE_ASK_PER_HOUR
export const SITE_VENDOR_PER_DAY = SITE_ASK_PER_DAY
export const SITE_VENDOR_DOOR_PER_DAY = SITE_ASK_DOOR_PER_DAY
/**
 * How many times a day a company already on record is mailed its link again (pick 499-O). The door is open, so a
 * stranger can type a company's address: past this many the door still says its thanks and mails nothing.
 */
export const SITE_VENDOR_AGAIN_PER_DAY = 3

export interface SiteVendor {
  company: string
  /** One trade (pick 499-Q): the app's own word when what they typed matches one, else what they typed. */
  trade: string
  name: string
  /** Always there: the link goes by email alone. */
  email: string
  phone: string | null
}

export type SiteVendorMistake = 'noCompany' | 'noTrade' | 'noName' | 'noEmail' | 'badEmail' | 'badPhone' | 'noLinks'

export type SiteVendorRead =
  | { ok: true; vendor: SiteVendor }
  /** The hidden box was filled. The door answers as if it took the application and writes nothing. */
  | { ok: false; why: 'trap' }
  /** A person's mistake, said back to them in the page's words. */
  | { ok: false; why: SiteVendorMistake }

/** One box on one line: a name is never two lines, in a list or in the greeting of a mail. */
const line = (v: unknown, cap: number): string => siteAskText(typeof v === 'string' ? v.replace(/\s+/g, ' ') : v, cap)

/** A web address inside a name. The words go into a mail's greeting, so the door mails no stranger's link for them. */
const HOLDS_A_LINK = /:\/\/|\bwww\.|\bhttps?\b/i

/** The trade as the app writes it when what they typed is one of the app's words in any case, else as typed. */
export function siteVendorTrade(typed: string, tradeWords: readonly string[]): string {
  const want = typed.trim().toLowerCase()
  return tradeWords.find((w) => w.trim().toLowerCase() === want) ?? typed.trim()
}

/** The form's body as an application, or why not. Reads only the boxes it knows; anything else in the body is dropped. */
export function readSiteVendor(body: unknown, tradeWords: readonly string[]): SiteVendorRead {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (siteAskText(b[SITE_VENDOR_HIDDEN_BOX], 400)) return { ok: false, why: 'trap' }
  const company = line(b.company, SITE_VENDOR_CAPS.company)
  if (!company) return { ok: false, why: 'noCompany' }
  const tradeRaw = line(b.trade, SITE_VENDOR_CAPS.trade)
  if (!tradeRaw) return { ok: false, why: 'noTrade' }
  const name = line(b.name, SITE_VENDOR_CAPS.name)
  if (!name) return { ok: false, why: 'noName' }
  const email = line(b.email, SITE_VENDOR_CAPS.email).toLowerCase()
  if (!email) return { ok: false, why: 'noEmail' }
  if (!SITE_ASK_EMAIL.test(email)) return { ok: false, why: 'badEmail' }
  const phoneRaw = line(b.phone, SITE_VENDOR_CAPS.phone)
  const phone = phoneRaw ? siteAskPhone(phoneRaw) : null
  if (phoneRaw && !phone) return { ok: false, why: 'badPhone' }
  if ([company, tradeRaw, name].some((w) => HOLDS_A_LINK.test(w))) return { ok: false, why: 'noLinks' }
  return { ok: true, vendor: { company, trade: siteVendorTrade(tradeRaw, tradeWords), name, email, phone } }
}

/** What the page says for each mistake. Plain, and never a hint of what the trap is. */
export const SITE_VENDOR_WORDS: Record<SiteVendorMistake | 'limited', string> = {
  noCompany: 'Please tell us your company’s name.',
  noTrade: 'Please tell us the trade your company does.',
  noName: 'Please tell us your name.',
  noEmail: 'Please give us an email address. We send the link to your page there.',
  badEmail: 'That email address does not look right. Please check it.',
  badPhone: 'That phone number does not look right. Please give all ten digits.',
  noLinks: 'Please leave web addresses out of the names.',
  limited: 'We have several applications from you already. Please call us, or try again later.',
}

/** The limit: per address an hour and a day, and the whole door a day. `site_vendor_land` holds the same numbers under its lock. */
export function siteVendorAllowed(counts: SiteAskCounts): boolean {
  return counts.lastHour < SITE_VENDOR_PER_HOUR && counts.lastDay < SITE_VENDOR_PER_DAY && (counts.doorLastDay ?? 0) < SITE_VENDOR_DOOR_PER_DAY
}

// ---------- What the page hears, and what the mail says ----------

/**
 * What the page says once the door took the post. A new company, one already on record and the trap all hear these
 * words (pick 499-O), so the page never tells a stranger who is on record. It never carries the link.
 */
export const SITE_VENDOR_THANKS = 'Thank you. Look for an email from us with the link to finish your application.'

/** What the page says when the door itself failed, or the mail did not go. A second try mails the link again. */
export const SITE_VENDOR_FAILED = 'That did not go through. Please try again, or call us.'

/** The mail's subject. No word of it is the vendor's. */
export const SITE_VENDOR_SUBJECT = 'Your application to Click Construction'

/** The mail's lines, under the greeting and over the portal's button. No word of them is the vendor's. */
export const SITE_VENDOR_LINES: readonly string[] = [
  'Thank you for applying to work with Click Construction.',
  'Your page with us opens from the button below. Please add your license number, your insurance certificate and two references there.',
  'We read an application once all three are in.',
]

/** Who the mail is from, under the thanks. */
export const SITE_VENDOR_SIGNER = 'The office'
