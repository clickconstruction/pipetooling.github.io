/**
 * The site's second public door (punch list #499, PR 2): what it does with one vendor's post, in order. The function
 * `site-vendor` is this file with a database and a mail service behind it.
 *
 * The order is the rule, as it is for a visitor's ask (`siteAskDoor.ts`). The hidden box and the form's shape are read
 * first and touch nothing. The limit is counted next, a read. Only a post that passed all three is written, by one
 * call that writes all of it or none (`site_vendor_land`, which counts the limit again under its lock). The mail goes
 * last, to the address the database hands back and to no other, and the answer never carries the link.
 *
 * Dependency-free on purpose, like `siteVendorGuard.ts`: `src/lib/siteVendorDoor.test.ts` runs it with a made-up
 * database and a made-up mail service.
 */
import type { SiteAskCounts } from './siteAskGuard.ts'
import {
  SITE_VENDOR_AGAIN_PER_DAY,
  SITE_VENDOR_DOOR_PER_DAY,
  SITE_VENDOR_FAILED,
  SITE_VENDOR_PER_DAY,
  SITE_VENDOR_PER_HOUR,
  SITE_VENDOR_THANKS,
  SITE_VENDOR_WORDS,
  readSiteVendor,
  siteVendorAllowed,
  type SiteVendorMistake,
} from './siteVendorGuard.ts'

/** What `site_vendor_land` is handed. Nothing here names an owner, a vetting, a link or an id: the server picks those. */
export interface SiteVendorLanding {
  addressHash: string
  perHour: number
  perDay: number
  doorPerDay: number
  againPerDay: number
  company: string
  trade: string
  name: string
  email: string
  phone: string | null
}

/** What the write hands back. `mail` is null when nothing is to be mailed. */
export interface SiteVendorLanded {
  /** The count under the lock was past the limit and nothing was written. */
  limited: boolean
  /** The company was on record already (pick 499-O): no second company was made. */
  existing: boolean
  /**
   * The mail to send: the address on record, the company's link, the company its kept copy is filed under, and the
   * names on record for the greeting. Null: the
   * company has no address on record, the office turned its link off, or it was mailed its link enough for one day.
   */
  mail: { to: string; token: string; companyId: string; company: string; contactName: string } | null
}

/** The door's three reaches outside itself. */
export interface SiteVendorIo {
  /** How many applications were kept from this address and through the whole door. A read. */
  counts(addressHash: string): Promise<SiteAskCounts>
  /** The one write, all or nothing. */
  land(landing: SiteVendorLanding): Promise<SiteVendorLanded>
  /** The link's mail. False: the mail service refused it. */
  send(mail: NonNullable<SiteVendorLanded['mail']>): Promise<boolean>
}

/** How one post ended, for the log. Never a word a vendor wrote, and never the link. */
export type SiteVendorOutcome = 'applied' | 'again' | 'quiet' | 'trap' | 'limited' | 'failed' | 'mailFailed' | `refused:${SiteVendorMistake}`

export interface SiteVendorAnswer {
  status: number
  body: { ok: true; thanks: string } | { ok: false; code: string; error: string }
  outcome: SiteVendorOutcome
}

const limited: SiteVendorAnswer = { status: 429, body: { ok: false, code: 'limited', error: SITE_VENDOR_WORDS.limited }, outcome: 'limited' }
const thanks = (outcome: SiteVendorOutcome): SiteVendorAnswer => ({ status: 200, body: { ok: true, thanks: SITE_VENDOR_THANKS }, outcome })

/**
 * One post through the door. `body` is whatever the request carried, `addressHash` the fingerprint of where it came
 * from, and `tradeWords` the app's own trade words.
 */
export async function answerSiteVendor(body: unknown, addressHash: string, io: SiteVendorIo, tradeWords: readonly string[]): Promise<SiteVendorAnswer> {
  const read = readSiteVendor(body, tradeWords)
  if (!read.ok) {
    // The trap hears what a kept application hears, so a script learns nothing. Nothing was read or written.
    if (read.why === 'trap') return thanks('trap')
    return { status: 422, body: { ok: false, code: read.why, error: SITE_VENDOR_WORDS[read.why] }, outcome: `refused:${read.why}` }
  }
  let landed: SiteVendorLanded
  try {
    if (!siteVendorAllowed(await io.counts(addressHash))) return limited
    const { vendor } = read
    landed = await io.land({
      addressHash,
      perHour: SITE_VENDOR_PER_HOUR,
      perDay: SITE_VENDOR_PER_DAY,
      doorPerDay: SITE_VENDOR_DOOR_PER_DAY,
      againPerDay: SITE_VENDOR_AGAIN_PER_DAY,
      company: vendor.company,
      trade: vendor.trade,
      name: vendor.name,
      email: vendor.email,
      phone: vendor.phone,
    })
  } catch {
    // A count that did not read or a write that did not land: nothing half-written stays (the write is one transaction).
    return { status: 500, body: { ok: false, code: 'failed', error: SITE_VENDOR_FAILED }, outcome: 'failed' }
  }
  if (landed.limited) return limited
  // Nothing to mail: the same thanks, so the page never says who is on record or whose link is off.
  if (!landed.mail) return thanks('quiet')
  let sent = false
  try {
    sent = await io.send(landed.mail)
  } catch {
    sent = false
  }
  // The company is on record and its mail did not go: the vendor tries again, and the second post mails the link.
  if (!sent) return { status: 500, body: { ok: false, code: 'failed', error: SITE_VENDOR_FAILED }, outcome: 'mailFailed' }
  return thanks(landed.existing ? 'again' : 'applied')
}
