/**
 * The site's public door (punch list #499): what it does with one post, in order. The function `site-ask` is this
 * file with a database behind it.
 *
 * The order is the rule. The hidden box and the form's shape are read first and touch nothing. The limit is counted
 * next, a read. Only an ask that passed all three is written, by one call that writes all of it or none
 * (`site_ask_land`, which counts the limit again under its lock). So every refusal happens before any row is written.
 *
 * Dependency-free on purpose, like `siteAskGuard.ts`: `src/lib/siteAskDoor.test.ts` runs it with a made-up database.
 */
import {
  SITE_ASK_DOOR_PER_DAY,
  SITE_ASK_FAILED,
  SITE_ASK_PER_DAY,
  SITE_ASK_PER_HOUR,
  SITE_ASK_SOURCE,
  SITE_ASK_THANKS,
  SITE_ASK_WORDS,
  readSiteAsk,
  siteAskAllowed,
  siteAskLine,
  siteAskNotes,
  type SiteAskCounts,
} from './siteAskGuard.ts'

/** What `site_ask_land` is handed. Nothing here names an owner, a channel, a role or an id: the server picks those. */
export interface SiteAskLanding {
  addressHash: string
  perHour: number
  perDay: number
  doorPerDay: number
  name: string
  email: string | null
  phone: string | null
  city: string
  source: string
  notes: string
  line: string
}

/** The door's two reaches into the database. */
export interface SiteAskIo {
  /** How many asks were kept from this address and through the whole door. A read. */
  counts(addressHash: string): Promise<SiteAskCounts>
  /** The one write, all or nothing. `limited`: the count under the lock was past the limit and nothing was written. */
  land(landing: SiteAskLanding): Promise<{ limited: boolean }>
}

/** How one post ended, for the log. Never a word a visitor wrote. */
export type SiteAskOutcome = 'landed' | 'trap' | 'limited' | 'failed' | `refused:${'noName' | 'noReach' | 'badEmail' | 'badPhone' | 'noWords'}`

export interface SiteAskAnswer {
  status: number
  body: { ok: true; thanks: string } | { ok: false; code: string; error: string }
  outcome: SiteAskOutcome
}

const limited: SiteAskAnswer = { status: 429, body: { ok: false, code: 'limited', error: SITE_ASK_WORDS.limited }, outcome: 'limited' }

/** One post through the door. `body` is whatever the request carried; `addressHash` is the fingerprint of where it came from. */
export async function answerSiteAsk(body: unknown, addressHash: string, io: SiteAskIo): Promise<SiteAskAnswer> {
  const read = readSiteAsk(body)
  if (!read.ok) {
    // The trap hears what a kept ask hears, so a script learns nothing. Nothing was read or written.
    if (read.why === 'trap') return { status: 200, body: { ok: true, thanks: SITE_ASK_THANKS }, outcome: 'trap' }
    return { status: 422, body: { ok: false, code: read.why, error: SITE_ASK_WORDS[read.why] }, outcome: `refused:${read.why}` }
  }
  try {
    if (!siteAskAllowed(await io.counts(addressHash))) return limited
    const { ask } = read
    const landed = await io.land({
      addressHash,
      perHour: SITE_ASK_PER_HOUR,
      perDay: SITE_ASK_PER_DAY,
      doorPerDay: SITE_ASK_DOOR_PER_DAY,
      name: ask.name,
      email: ask.email,
      phone: ask.phone,
      city: ask.city,
      source: SITE_ASK_SOURCE,
      notes: siteAskNotes(ask),
      line: siteAskLine(ask),
    })
    if (landed.limited) return limited
    return { status: 200, body: { ok: true, thanks: SITE_ASK_THANKS }, outcome: 'landed' }
  } catch {
    // A count that did not read or a write that did not land: the visitor is told to try again or call, and nothing
    // half-written stays (the write is one transaction).
    return { status: 500, body: { ok: false, code: 'failed', error: SITE_ASK_FAILED }, outcome: 'failed' }
  }
}

/** The post's body as the form's boxes: JSON, or a plain form post. Anything else, or anything unreadable, is no boxes. */
export function siteAskBody(contentType: string | null, raw: string): unknown {
  const type = (contentType ?? '').toLowerCase()
  if (type.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(raw))
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** The most a post's body may weigh, in characters. The words are cut at 4,000; a body past this is not a form. */
export const SITE_ASK_MAX_BODY = 20_000
