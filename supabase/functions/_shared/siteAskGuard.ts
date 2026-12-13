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
/** How many asks the whole door takes in a day, whatever the address: a script that changes its address stops here. */
export const SITE_ASK_DOOR_PER_DAY = 60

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

/** One box as kept text: control characters dropped, runs of spaces made one, trimmed and cut at `cap`. Anything that is not text is empty. */
export const siteAskText = (v: unknown, cap: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, cap) : '')

/** An address a mail can go to: one @, no spaces, a dot in the part after it. */
export const SITE_ASK_EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/

/** Ten digits of a US number, or eleven that start with 1, as +1 and ten digits. Null: not a number we can reach. */
export function siteAskPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  return ten.length === 10 && !/^[01]/.test(ten) ? `+1${ten}` : null
}

/** The form's body as an ask, or why not. Reads only the boxes it knows; anything else in the body is dropped. */
export function readSiteAsk(body: unknown): SiteAskRead {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (siteAskText(b[SITE_ASK_HIDDEN_BOX], 400)) return { ok: false, why: 'trap' }
  const name = siteAskText(b.name, SITE_ASK_CAPS.name)
  if (!name) return { ok: false, why: 'noName' }
  const emailRaw = siteAskText(b.email, SITE_ASK_CAPS.email).toLowerCase()
  const phoneRaw = siteAskText(b.phone, SITE_ASK_CAPS.phone)
  if (!emailRaw && !phoneRaw) return { ok: false, why: 'noReach' }
  if (emailRaw && !SITE_ASK_EMAIL.test(emailRaw)) return { ok: false, why: 'badEmail' }
  const phone = phoneRaw ? siteAskPhone(phoneRaw) : null
  if (phoneRaw && !phone) return { ok: false, why: 'badPhone' }
  const message = siteAskText(b.message, SITE_ASK_CAPS.message)
  if (!message) return { ok: false, why: 'noWords' }
  return {
    ok: true,
    ask: {
      name,
      email: emailRaw || null,
      phone,
      company: siteAskText(b.company, SITE_ASK_CAPS.company),
      role: siteAskText(b.role, SITE_ASK_CAPS.role),
      city: siteAskText(b.city, SITE_ASK_CAPS.city),
      projectType: siteAskText(b.project_type, SITE_ASK_CAPS.projectType),
      stage: siteAskText(b.stage, SITE_ASK_CAPS.stage),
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

/** How many asks were kept: from one address in the last hour and the last day, and through the whole door in the last day. */
export interface SiteAskCounts {
  lastHour: number
  lastDay: number
  /** Missing reads none: the door's own ceiling is then not asked. */
  doorLastDay?: number
}

/** The limit: per address an hour and a day, and the whole door a day. `site_ask_land` holds the same numbers under its lock. */
export function siteAskAllowed(counts: SiteAskCounts): boolean {
  return counts.lastHour < SITE_ASK_PER_HOUR && counts.lastDay < SITE_ASK_PER_DAY && (counts.doorLastDay ?? 0) < SITE_ASK_DOOR_PER_DAY
}

// ---------- What is kept, and in which words ----------

/** The mark on the Prospects row (`prospects.source`) and the opening words of the line on Messages. The card's words. */
export const SITE_ASK_SOURCE = 'Asked on the site'

/** What the page says once the ask is kept. The trap hears the same words. */
export const SITE_ASK_THANKS = 'Thank you. A person has your note and will answer you.'

/** What the page says when the door itself failed. */
export const SITE_ASK_FAILED = 'That did not go through. Please try again, or call us.'

const fact = (label: string, value: string): string[] => (value ? [`${label}: ${value}`] : [])

/**
 * The Prospects row's notes: the mark, the job's three facts, then the company and the role they gave (pick 499-E
 * keeps those two here and nowhere else), then their words.
 */
export function siteAskNotes(ask: SiteAsk): string {
  const facts = [...fact('Project type', ask.projectType), ...fact('Stage', ask.stage), ...fact('City', ask.city), ...fact('Company', ask.company), ...fact('Role', ask.role)]
  return [`${SITE_ASK_SOURCE}.`, ...facts, '', 'Their words:', ask.message].join('\n')
}

/**
 * The one line on their Messages thread: the mark, the job and where it stands on one line, then their own words.
 * The New list shows a line's opening words, so the mark comes first.
 */
export function siteAskLine(ask: SiteAsk): string {
  const facts = [...fact('Project type', ask.projectType), ...fact('City', ask.city), ...fact('Stage', ask.stage)]
  const head = facts.length ? `${SITE_ASK_SOURCE}. ${facts.join('. ')}.` : `${SITE_ASK_SOURCE}.`
  return `${head}\n\n${ask.message}`
}
