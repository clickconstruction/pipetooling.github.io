/**
 * The guard of the site's public door (punch list #499): the pure half, read before anything is written.
 *
 * A visitor's ask is a public write onto prod, with no sign-in and no code. Three things keep junk out, as the
 * site's own form does today: a hidden box a person never fills, a shape the words must have, and a limit per
 * address. This file decides; the function counts and writes. Dependency-free on purpose, like
 * `publicEventThrottleDecision.ts`: `src/lib/siteAskGuard.test.ts` imports it straight into the app's tsc
 * program, so nothing here may reach for a Deno URL import.
 */

/** The hidden box's name on the site's form. A person never sees it; a script fills every box. */
export const SITE_ASK_HIDDEN_BOX = 'website'

/** How long each kept word may be. Longer is cut, never refused: a long note is still a person. */
export const SITE_ASK_CAPS = { name: 120, email: 200, phone: 40, company: 160, role: 80, city: 120, projectType: 80, stage: 80, message: 4000 } as const

/** How many asks one address may send. A person sends one and maybe a second; a loop sends hundreds. */
export const SITE_ASK_PER_HOUR = 5
export const SITE_ASK_PER_DAY = 20

export interface SiteAsk {
  name: string
  /** One of the two is there, always. */
  email: string | null
  phone: string | null
  company: string
  role: string
  city: string
  projectType: string
  stage: string
  message: string
}

export type SiteAskRead =
  | { ok: true; ask: SiteAsk }
  /** The hidden box was filled. The door answers as if it took the ask and writes nothing. */
  | { ok: false; why: 'trap' }
  /** A person's mistake, said back to them in the page's words. */
  | { ok: false; why: 'noName' | 'noReach' | 'badEmail' | 'badPhone' | 'noWords' }

const text = (v: unknown, cap: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, cap) : '')

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/

/** Ten digits of a US number, or eleven that start with 1, as +1 and ten digits. Null: not a number we can reach. */
export function siteAskPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  return ten.length === 10 && !/^[01]/.test(ten) ? `+1${ten}` : null
}

/** The form's body as an ask, or why not. Reads only the boxes it knows; anything else in the body is dropped. */
export function readSiteAsk(body: unknown): SiteAskRead {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (text(b[SITE_ASK_HIDDEN_BOX], 400)) return { ok: false, why: 'trap' }
  const name = text(b.name, SITE_ASK_CAPS.name)
  if (!name) return { ok: false, why: 'noName' }
  const emailRaw = text(b.email, SITE_ASK_CAPS.email).toLowerCase()
  const phoneRaw = text(b.phone, SITE_ASK_CAPS.phone)
  if (!emailRaw && !phoneRaw) return { ok: false, why: 'noReach' }
  if (emailRaw && !EMAIL.test(emailRaw)) return { ok: false, why: 'badEmail' }
  const phone = phoneRaw ? siteAskPhone(phoneRaw) : null
  if (phoneRaw && !phone) return { ok: false, why: 'badPhone' }
  const message = text(b.message, SITE_ASK_CAPS.message)
  if (!message) return { ok: false, why: 'noWords' }
  return {
    ok: true,
    ask: {
      name,
      email: emailRaw || null,
      phone,
      company: text(b.company, SITE_ASK_CAPS.company),
      role: text(b.role, SITE_ASK_CAPS.role),
      city: text(b.city, SITE_ASK_CAPS.city),
      projectType: text(b.project_type, SITE_ASK_CAPS.projectType),
      stage: text(b.stage, SITE_ASK_CAPS.stage),
      message,
    },
  }
}

/** What the page says for each mistake. Plain, and never a hint of what the trap is. */
export const SITE_ASK_WORDS: Record<Exclude<Extract<SiteAskRead, { ok: false }>['why'], 'trap'> | 'limited', string> = {
  noName: 'Please tell us your name.',
  noReach: 'Please give us a phone number or an email address, so we can answer you.',
  badEmail: 'That email address does not look right. Please check it.',
  badPhone: 'That phone number does not look right. Please give all ten digits.',
  noWords: 'Please tell us a little about your job.',
  limited: 'We have several notes from you already. Please call us, or try again later.',
}

/** The limit per address, given how many asks that address sent in the last hour and the last day. */
export function siteAskAllowed(counts: { lastHour: number; lastDay: number }): boolean {
  return counts.lastHour < SITE_ASK_PER_HOUR && counts.lastDay < SITE_ASK_PER_DAY
}
