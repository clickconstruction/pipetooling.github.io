/**
 * A signing code (punch list #458, step 4): the rules of the code anyone at the table can use.
 *
 * A Leader shows one code. Each person who scans it types who they are and gets a paper of their own, on a signing
 * link of their own. The code is a row of `signing_codes`. It keeps a hash of its token, the library paper, the site,
 * who showed it and when it ends. It never keeps the token itself. A paper that came off a code keeps the code and the
 * person's key on its own row (`signing_code_id`, `signing_code_person_key`).
 *
 * The rules, each one function here:
 *
 *   - **Who may show one.** The four roles that send a paper, never a training account or a digital twin, in the
 *     send's own words (`signingCodeCallerRefusal`).
 *   - **Which paper.** Any library paper a send can send: words, a form, or a link (the owner's answer of 2026-11-30
 *     to call 10). A paper with nothing to sign and a paper held for a blank are refused (`signingCodePaperRefusal`).
 *   - **Two kinds of code** (the owner's answers to calls 3 and 9). A `window` code lives while its window shows, one
 *     hour and 25 papers at the most. A `print` code is made to be printed: its maker sets the day it ends and how
 *     many papers it may make (`signingCodeLife`).
 *   - **When it has ended** (`signingCodeState`). A code that has ended names nothing to whoever scans it.
 *   - **How many papers.** The count is kept on the code's own row and taken one seat at a time in the database, so
 *     two scans at once never pass its limit.
 *   - **Who the walk-up is.** A full name and a company that may stay empty (`walkUpEntry`). Their key on a code is
 *     their name with the device it was typed on, a random id the page keeps there, so the same phone and name come
 *     back to the paper they started (punch list #471, step 3). The email or the mobile is asked at the signing,
 *     after the paper is read (`signerReach`, `paperAsksReach`). A page kept from before that still sends the email
 *     or the mobile here, and is keyed by it with the name as before, so two people who share a phone or one address
 *     each get a paper of their own (the owner's answer to call 12).
 *   - **One paper per person per code.** The same key on the same code is handed the paper it started
 *     (`walkUpPlan`). The table's own index holds it when two presses race.
 *   - **A typed company.** It is filed under a company on file only when the cleaned names are equal and exactly one
 *     company has that name (`companyOnFile`). The public page is never told which.
 *
 * Pure: no clock of its own, no network. The functions that use it are `signing-code` and `signing-code-open`. The
 * app reads the same file, so the window and the functions never disagree. Tested under vitest.
 */
import { signingCallerRefusal, type SigningCaller, type SigningRefusal } from './contractSigningSend.ts'
import { normalizeIdentityKey } from './identityKey.ts'
import { PARTY_PAPER_PREFIX, SIGNER_EMAIL_MAX, paperWord } from './paperSigner.ts'

/** A window's code works this long at the most. Ending it by hand is sooner. */
export const SIGNING_CODE_MINUTES = 60
/** A window's code makes this many papers at the most. */
export const SIGNING_CODE_PAPER_CAP = 25
/** A printed code may end this many days out at the most. The table allows a year: this is the pick inside it. */
export const SIGNING_CODE_PRINT_MAX_DAYS = 90
/** A printed code may be given this many papers at the most. The table allows 1000. */
export const SIGNING_CODE_PRINT_MAX_PAPERS = 500
/** The limit a printed code starts on, before its maker changes it. */
export const SIGNING_CODE_PRINT_PAPERS_START = 25
/** A printed code must work at least this long, so one is never made already over. */
export const SIGNING_CODE_PRINT_MIN_MINUTES = 10
/** A walk-up's own signing link works this long, as every signing link does. */
export const SIGNING_CODE_LINK_DAYS = 14
/** The public page a code opens. The token rides in `c`. */
export const SIGNING_CODE_PATH = '/contract/code'
/**
 * The short path a code is drawn with (punch list #471, step 2): `/g/s/<token>`. Every copy of the app kept since
 * 2026-09-29 hands a `/g/…` address to the network, so a phone that holds an older copy still gets today's app on the
 * first scan (finding 762). The app then goes on to `SIGNING_CODE_PATH`.
 */
export const SIGNING_CODE_SHORT_PATH = '/g/s'
/** The short host: prts.co forwards every path, lower-cased, to the app (`scripts/cloudflare/prts-co-redirect.md`). */
export const SIGNING_CODE_SHORT_HOST = 'prts.co'
/** The hosts prts.co stands in for. A code made anywhere else, a dev server say, keeps its own origin. */
export const SIGNING_CODE_APP_HOSTS: readonly string[] = ['clicktooling.com', 'www.clicktooling.com']
/** How many letters a code's token has: 75 bits, the longest that keeps the code at 29 squares with a mark in it. */
export const SIGNING_CODE_TOKEN_LENGTH = 15
/** The letters of a token: digits and capitals with I, L, O and U left out, 32 in all, so a code packs them as letters. */
export const SIGNING_CODE_TOKEN_LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
/**
 * A token as it is kept and compared: lower-cased, because prts.co lower-cases the path it forwards. Either a token
 * of today, or the 64 hex characters of a code made before v2.9162, which works for as long as its code lives.
 */
export const SIGNING_CODE_TOKEN = /^(?:[0-9a-f]{64}|[0-9a-hjkmnp-tv-z]{15})$/

/** The words a refusal says. The page that scans and the window that shows read the same ones. */
export const SIGNING_CODE_WORDS = {
  /** A late scan: it names no paper, no site and nobody. */
  ended: 'This code has ended.',
  endedHint: 'Ask the person who showed it for a new one.',
  full: 'This code has made every paper it can. Ask the person who showed it for a new one.',
  alreadySigned: 'You already signed this paper. Nothing more is needed from you.',
  settings: 'This paper is built from a job’s settings, so it is signed from the job. Pick another.',
  printEnds: `Pick the day the code ends. It can be up to ${SIGNING_CODE_PRINT_MAX_DAYS} days out.`,
  printPapers: `Type how many papers the code may make, from 1 to ${SIGNING_CODE_PRINT_MAX_PAPERS}.`,
  gone: 'That paper is not in the Contract library any more. Pick another.',
  site: 'The site could not be read. Close this and show the code again.',
  name: 'Type your full name.',
  reach: 'Type an email address or a mobile number.',
  email: 'That email address does not look right.',
  mobile: 'That mobile number does not look right. Type all ten digits.',
  title: 'Type your title. The paper prints it.',
  blanks: 'This paper has a blank with no value for this site yet. Set it first.',
} as const

// ── Who may show a code ───────────────────────────────────────────────────────────────────────────────────────────────

/** Who may show a code: whoever may send a paper for signature, refused in the send's own words. */
export function signingCodeCallerRefusal(caller: SigningCaller | null | undefined): SigningRefusal | null {
  return signingCallerRefusal(caller)
}

// ── Which paper ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** A Contract library paper as far as a code reads it. */
export interface CodeLibraryPaper {
  id: string
  document_name: string
  book_body_html: string | null
  book_body_format: string | null
  form_template_id?: string | null
  /** A link to the paper, for one that is read somewhere else and signed here. */
  canonical_document_url?: string | null
  /** The settings list of a paper built from a job's settings: such a paper has no words of its own. */
  settings_def?: unknown
  /** The paper's Spanish name, when the library keeps one. */
  name_es?: string | null
}

/** True for a paper built from a job's settings: its row carries a settings list. */
function builtFromSettings(paper: CodeLibraryPaper): boolean {
  return typeof paper.settings_def === 'object' && paper.settings_def !== null
}

/** What the send window says of a paper with nothing to sign. One sentence, held equal to `quickSendNoContentWords`. */
export function signingCodeNoWords(documentName: string): string {
  return `No signable content found for “${documentName}” — add contract text to its Contract Book entry first.`
}

/**
 * Why a library paper cannot go off a code, or null when it can. Any paper a send can send goes: words, a form, or a
 * link. A paper built from a job's settings is signed from its job, and a paper with nothing to sign is refused in the
 * send window's own sentence. `blankHold` is a reason the caller already holds for not sending the paper now, such
 * as the send's own words for a blank with no value. The functions pass none: they ask the blanks files themselves
 * (`signingCodeBlanks.ts`, `codeBlanksVerdict`).
 */
export function signingCodePaperRefusal(paper: CodeLibraryPaper | null | undefined, blankHold?: string | null): SigningRefusal | null {
  if (!paper) return { status: 404, error: SIGNING_CODE_WORDS.gone }
  const words = (paper.book_body_html ?? '').trim()
  const link = (paper.canonical_document_url ?? '').trim()
  if (!paper.form_template_id && !words && !link) {
    return { status: 400, error: builtFromSettings(paper) ? SIGNING_CODE_WORDS.settings : signingCodeNoWords(paper.document_name) }
  }
  const hold = (blankHold ?? '').trim()
  if (hold) return { status: 400, error: hold }
  return null
}

// ── The site ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The four columns a paper's row keeps for its site. A code keeps the same four and hands them to each paper. */
export interface CodeSiteColumns {
  site_development_id: string | null
  site_address_key: string | null
  site_address: string | null
  site_prints_address: boolean
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** The longest key and address a paper's row takes, as `paperSite.ts` holds them. */
const SITE_KEY_MAX = 300
const SITE_ADDRESS_MAX = 500
const NO_SITE: CodeSiteColumns = { site_development_id: null, site_address_key: null, site_address: null, site_prints_address: false }

const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

/**
 * The site a code names, from what the window posts: a development, or an address by its cleaned key with the address
 * as written, or none. Never both. The print is always off: a signer off a code reads nothing about the site.
 * Null when what was posted is no site a paper's row could keep.
 */
export function signingCodeSite(input: { site_development_id?: unknown; site_address_key?: unknown; site_address?: unknown } | null | undefined): CodeSiteColumns | null {
  const development = text(input?.site_development_id)
  const key = text(input?.site_address_key)
  const address = text(input?.site_address)
  if (!development && !key && !address) return { ...NO_SITE }
  if (development) {
    if (key || address || !UUID.test(development)) return null
    return { ...NO_SITE, site_development_id: development.toLowerCase() }
  }
  if (!key || !address || key.length > SITE_KEY_MAX) return null
  return { ...NO_SITE, site_address_key: key, site_address: address.slice(0, SITE_ADDRESS_MAX).trim() }
}

// ── How long it lives, and how many papers ────────────────────────────────────────────────────────────────────────────

/** The two kinds of code. */
export type SigningCodeKind = 'window' | 'print'

/** A code's row as far as these rules read it. */
export interface SigningCodeRow {
  id: string
  shown_by: string
  /** Left out on a row read before the column was asked for: a window's code. */
  kind?: SigningCodeKind | null
  book_document_id: string
  ends_at: string
  ended_at: string | null
  paper_cap: number
  papers_made: number
  site_development_id: string | null
  site_address_key: string | null
  site_address: string | null
}

/** When a window's code made now ends, at the latest. */
export function signingCodeEndsAt(nowMs: number): string {
  return new Date(nowMs + SIGNING_CODE_MINUTES * 60000).toISOString()
}

/** What the window posts about a code's kind and life. */
export interface CodeLifeBody {
  kind?: unknown
  /** A printed code's end, as an instant. */
  ends_at?: unknown
  /** A printed code's limit on papers. */
  paper_cap?: unknown
}

/**
 * The kind, the end and the limit a new code is written with. A window's code takes the table's own hour and 25
 * papers, and anything posted for either is passed over. A printed code needs both from its maker: an end at least
 * ten minutes off and at most 90 days out, and a limit from 1 to 500.
 */
export function signingCodeLife(body: CodeLifeBody | null | undefined, nowMs: number): { ok: true; kind: SigningCodeKind; endsAt: string | null; paperCap: number } | { ok: false; refusal: SigningRefusal } {
  if (body?.kind !== 'print') return { ok: true, kind: 'window', endsAt: null, paperCap: SIGNING_CODE_PAPER_CAP }
  const ends = typeof body.ends_at === 'string' ? Date.parse(body.ends_at) : NaN
  if (!Number.isFinite(ends) || ends < nowMs + SIGNING_CODE_PRINT_MIN_MINUTES * 60000 || ends > nowMs + SIGNING_CODE_PRINT_MAX_DAYS * 86400000) {
    return { ok: false, refusal: { status: 400, error: SIGNING_CODE_WORDS.printEnds } }
  }
  const cap = typeof body.paper_cap === 'number' ? body.paper_cap : typeof body.paper_cap === 'string' && /^\d+$/.test(body.paper_cap.trim()) ? Number(body.paper_cap.trim()) : NaN
  if (!Number.isInteger(cap) || cap < 1 || cap > SIGNING_CODE_PRINT_MAX_PAPERS) {
    return { ok: false, refusal: { status: 400, error: SIGNING_CODE_WORDS.printPapers } }
  }
  return { ok: true, kind: 'print', endsAt: new Date(ends).toISOString(), paperCap: cap }
}

/** Where a code stands: it works, someone ended it, or its hour is up. A date that cannot be read is an ended code. */
export type SigningCodeState = 'live' | 'ended' | 'timeUp'

export function signingCodeState(code: Pick<SigningCodeRow, 'ends_at' | 'ended_at'> | null | undefined, nowMs: number): SigningCodeState {
  if (!code || code.ended_at) return 'ended'
  const ends = Date.parse(code.ends_at)
  return Number.isFinite(ends) && ends > nowMs ? 'live' : 'timeUp'
}

/** True when a code has made every paper it may: its own limit, and never more than its kind allows. */
export function signingCodeIsFull(code: Pick<SigningCodeRow, 'paper_cap' | 'papers_made' | 'kind'>): boolean {
  const most = code.kind === 'print' ? SIGNING_CODE_PRINT_MAX_PAPERS : SIGNING_CODE_PAPER_CAP
  const cap = Math.min(Math.max(Math.trunc(Number(code.paper_cap)) || 0, 0), most)
  return (Math.trunc(Number(code.papers_made)) || 0) >= cap
}

/** A token as it is kept and compared, or '' when it is not one. */
export function signingCodeToken(raw: unknown): string {
  const token = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  return SIGNING_CODE_TOKEN.test(token) ? token : ''
}

/**
 * A new token from random bytes: one letter a byte, and 256 is eight times 32, so every letter is as likely as the
 * next. Lower-cased, as it is kept.
 */
export function signingCodeTokenFrom(bytes: Uint8Array): string {
  let token = ''
  for (let i = 0; i < SIGNING_CODE_TOKEN_LENGTH; i += 1) token += SIGNING_CODE_TOKEN_LETTERS[(bytes[i] ?? 0) & 31]
  return token.toLowerCase()
}

/**
 * The address a code is drawn from (punch list #471, step 2). On the app's own host it is the short one in capitals,
 * `HTTPS://PRTS.CO/G/S/<TOKEN>`: 35 characters a code packs as letters, 29 squares a side with a mark in the middle,
 * where the address before it was 41 squares with none. Anywhere else it keeps its own origin, so a code made on a
 * dev server opens that server.
 */
export function signingCodeUrl(origin: string, rawToken: string): string {
  const base = origin.replace(/\/+$/, '')
  const host = (/^https?:\/\/([^/:?#]+)/i.exec(base)?.[1] ?? '').toLowerCase()
  const token = rawToken.trim()
  if (SIGNING_CODE_APP_HOSTS.includes(host)) return `https://${SIGNING_CODE_SHORT_HOST}${SIGNING_CODE_SHORT_PATH}/${encodeURIComponent(token)}`.toUpperCase()
  return `${base}${SIGNING_CODE_SHORT_PATH}/${encodeURIComponent(token.toLowerCase())}`
}

/**
 * The token in a code's address, in either shape: the short path of today or `?c=` on the public page. '' when the
 * address holds none.
 */
export function signingCodeTokenOf(url: string): string {
  const text = (url ?? '').trim()
  const short = /\/g\/s\/([^/?#]+)/i.exec(text)?.[1]
  if (short) {
    try {
      return signingCodeToken(decodeURIComponent(short))
    } catch {
      return ''
    }
  }
  const query = /[?&]c=([^&#]+)/.exec(text)?.[1]
  if (!query) return ''
  try {
    return signingCodeToken(decodeURIComponent(query))
  } catch {
    return ''
  }
}

// ── Who the walk-up is ────────────────────────────────────────────────────────────────────────────────────────────────

/** What the public page posts. */
export interface WalkUpBody {
  name?: unknown
  /** Their title, for a paper that prints it. */
  title?: unknown
  company?: unknown
  /** Sent only by a page kept from before v2.9176, which asked them here. Today the signing page asks. */
  email?: unknown
  mobile?: unknown
  /** A random id the page keeps on the device, so the same phone and name come back to the paper they started. */
  device?: unknown
}

/** The box a refusal is about, so the page can mark it. `reach` is the pair: neither an email nor a mobile was typed. */
export type WalkUpBox = 'name' | 'reach' | 'email' | 'mobile' | 'title'

/** The blanks only the signer fills. They are asked on the code's page and never held against the code itself. */
const SIGNER_BLANKS: ReadonlyArray<string> = ['signer_name', 'signer_title']

/**
 * What a paper's missing blanks mean at each moment of a code's life. Before anyone has typed in (the make, the first
 * page), only a blank the site or the company fills holds the paper: the signer's own are asked later. Once a walk-up
 * has typed in, a missing title is a box to fill, and anything else still missing means the paper cannot be signed.
 */
export function codeBlanksVerdict(missing: ReadonlyArray<string>, stage: 'before' | 'typed'): 'ok' | 'title' | 'held' {
  const others = missing.filter((k) => !SIGNER_BLANKS.includes(k))
  if (others.length > 0) return 'held'
  if (stage === 'before') return 'ok'
  if (missing.includes('signer_title')) return 'title'
  return missing.length > 0 ? 'held' : 'ok'
}

/** A walk-up as the paper keeps them. */
export interface WalkUpEntry {
  name: string
  /** Their title, or null when they typed none. */
  title: string | null
  /** The company they typed, or null when they sign for themselves. */
  company: string | null
  /** Null until the signing asks, unless a page kept from before v2.9176 sent one. */
  email: string | null
  /** Ten digits. */
  mobile: string | null
  /** Who they are on one code: the device's id, else the email in lower case, else the mobile, then their name cleaned. */
  key: string
  /**
   * The channel their record is found or started by: the email when there is one, else the mobile. Null when they
   * gave neither yet: their record is started by name alone, and the signing places it (`signingCodeReach.ts`).
   */
  channel: { kind: 'email' | 'phone'; value: string } | null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A mobile as ten digits, or null: a leading 1 comes off, and anything else that is not ten digits is no number. */
export function mobileDigits(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const digits = value.replace(/\D+/g, '')
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  return ten.length === 10 ? ten : null
}

/** The device's id as the page sends it: 16 to 64 letters, digits and hyphens. Null for anything else. */
export function signingDevice(raw: unknown): string | null {
  const id = text(raw).toLowerCase()
  return /^[0-9a-z-]{16,64}$/.test(id) ? id : null
}

/** Where a signed copy goes, as the signer typed it: an email or a mobile, one of the two. */
export interface SignerReach {
  email: string | null
  /** Ten digits. */
  mobile: string | null
  /** The channel their record is found or started by: the email when there is one, else the mobile. */
  channel: { kind: 'email' | 'phone'; value: string }
}

/**
 * Read the email or the mobile a signer typed. One of the two is needed, and one that was typed must read right even
 * when the other is good. The rule is one, wherever it is asked: on a code's page kept from before v2.9176, and at the
 * signing since.
 */
export function signerReach(typed: { email?: unknown; mobile?: unknown } | null | undefined): { ok: true; reach: SignerReach } | { ok: false; box: 'reach' | 'email' | 'mobile'; error: string } {
  const emailTyped = text(typed?.email)
  const mobileTyped = text(typed?.mobile)
  if (!emailTyped && !mobileTyped) return { ok: false, box: 'reach', error: SIGNING_CODE_WORDS.reach }
  const email = emailTyped && emailTyped.length <= SIGNER_EMAIL_MAX && EMAIL.test(emailTyped) ? emailTyped : null
  if (emailTyped && !email) return { ok: false, box: 'email', error: SIGNING_CODE_WORDS.email }
  const mobile = mobileTyped ? mobileDigits(mobileTyped) : null
  if (mobileTyped && !mobile) return { ok: false, box: 'mobile', error: SIGNING_CODE_WORDS.mobile }
  const channel = email ? { kind: 'email' as const, value: email } : { kind: 'phone' as const, value: mobile! }
  return { ok: true, reach: { email, mobile, channel } }
}

/**
 * True when a paper off a code still wants the email or the mobile its signed copy goes to: the code's page took a
 * name alone, so the signing page asks and the signing takes it (punch list #471, step 3). Never true of a paper
 * that came by a link of its own.
 */
export function paperAsksReach(paper: { signing_code_id?: unknown; signer_email?: unknown; signer_phone?: unknown } | null | undefined): boolean {
  return text(paper?.signing_code_id) !== '' && text(paper?.signer_email) === '' && text(paper?.signer_phone) === ''
}

/**
 * Read what a walk-up typed. A full name is needed, with a letter in it. A company and a title may stay empty. With
 * the device's id and no email or mobile, that is all: the signing asks where the copy goes. An email or a mobile that
 * was sent is read by `signerReach`, and with no device's id one of the two is needed, as it was before v2.9176.
 */
export function walkUpEntry(body: WalkUpBody | null | undefined): { ok: true; entry: WalkUpEntry } | { ok: false; box: WalkUpBox; error: string } {
  const name = paperWord(body?.name)
  if (!name || name.length < 2 || !/\p{L}/u.test(name)) return { ok: false, box: 'name', error: SIGNING_CODE_WORDS.name }
  const company = paperWord(body?.company)
  const title = paperWord(body?.title)
  const who = `name:${normalizeIdentityKey(name)}`
  const device = signingDevice(body?.device)
  if (device && !text(body?.email) && !text(body?.mobile)) {
    // The name is part of the key, so two people on one phone each get a paper of their own.
    return { ok: true, entry: { name, title, company, email: null, mobile: null, key: `device:${device}|${who}`, channel: null } }
  }
  const read = signerReach(body)
  if (!read.ok) return read
  const { email, mobile, channel } = read.reach
  // The name is part of the key, so two people who share a phone or an address each get a paper of their own.
  const key = `${email ? `email:${email.toLowerCase()}` : `phone:${mobile}`}|${who}`
  return { ok: true, entry: { name, title, company, email, mobile, key, channel } }
}

// ── A typed company ───────────────────────────────────────────────────────────────────────────────────────────────────

/** The tables that hold a company on file, and so the records a walk-up's paper can be filed under. */
export type CompanyTable = 'customers' | 'supply_houses' | 'gc_companies'

/** A company on file. */
export interface CompanyOnFile {
  table: CompanyTable
  id: string
  name: string
}

/** The words a company's name ends with that say only what kind of business it is. */
const BUSINESS_ENDINGS = new Set(['inc', 'incorporated', 'llc', 'llp', 'lp', 'ltd', 'limited', 'co', 'company', 'corp', 'corporation', 'pllc', 'pc'])

/**
 * A company's name cleaned for the match: the app's one identity key (`normalizeIdentityKey`: lower case, accents off,
 * `&` as *and*, every mark a space) with the full stops taken out first and the endings that say only what kind of
 * business it is taken off the end. *Tallgrass Supply Co.* and *tallgrass supply* clean to the same words, and so do
 * *Ridgeline, L.L.C.* and *Ridgeline*. A name that is only such an ending keeps it, so it never cleans to nothing.
 */
export function cleanCompanyName(name: unknown): string {
  if (typeof name !== 'string') return ''
  const words = normalizeIdentityKey(name.replace(/\./g, '')).split(' ').filter(Boolean)
  while (words.length > 1 && BUSINESS_ENDINGS.has(words[words.length - 1]!)) words.pop()
  return words.join(' ')
}

/**
 * The word to look a typed company up by, so the function reads a few companies and not every one: the longest word
 * of its cleaned name, three letters or more. Null when there is none, and when the name as typed holds a letter the
 * cleaning changes (an accent), since a search by that word would miss the name on file. Null reads every company.
 */
export function companySearchWord(typed: string | null | undefined): string | null {
  const raw = (typed ?? '').toLowerCase()
  if (/[^\x00-\x7f]/.test(raw)) return null
  const words = cleanCompanyName(typed).split(' ').filter((w) => w.length >= 3 && raw.includes(w))
  if (words.length === 0) return null
  return words.reduce((best, w) => (w.length > best.length ? w : best))
}

/**
 * The one company on file a typed company is, or null. The cleaned names must be equal, and exactly one company may
 * have that name: a name two records share is nobody's, and the office files that paper by hand.
 */
export function companyOnFile(typed: string | null | undefined, companies: ReadonlyArray<CompanyOnFile>): CompanyOnFile | null {
  const want = cleanCompanyName(typed)
  if (!want) return null
  const found = companies.filter((c) => cleanCompanyName(c.name) === want)
  return found.length === 1 ? found[0]! : null
}

// ── One paper per person per code ─────────────────────────────────────────────────────────────────────────────────────

/** What a walk-up's press does. */
export type WalkUpPlan =
  /** The code no longer works: nothing is made, and nothing is said of the paper. */
  | { kind: 'ended' }
  /** They signed the paper this code gave them. */
  | { kind: 'signed' }
  /** They started a paper off this code before: it is handed back on a fresh link. */
  | { kind: 'again'; documentId: string }
  /** The code has made every paper it may. */
  | { kind: 'full' }
  /** A paper of their own is made. */
  | { kind: 'new' }

/**
 * Decide a walk-up's press. An ended code makes nothing, whoever asks. Someone who started a paper off this code is
 * handed that paper, never a second one, and is told when it is already signed. A paper that was taken back is gone,
 * so its person starts a new one. Anyone else gets a paper while the code has a seat left.
 */
export function walkUpPlan(args: { state: SigningCodeState; existing: { id: string; status: string } | null | undefined; full: boolean }): WalkUpPlan {
  if (args.state !== 'live') return { kind: 'ended' }
  if (args.existing) return args.existing.status === 'signed' ? { kind: 'signed' } : { kind: 'again', documentId: args.existing.id }
  return args.full ? { kind: 'full' } : { kind: 'new' }
}

// ── The paper a walk-up gets ──────────────────────────────────────────────────────────────────────────────────────────

const sameWords = (a: string | null, b: string | null): boolean => !!a && !!b && a.toLowerCase() === b.toLowerCase()

/**
 * The row of `person_contract_documents` a walk-up's paper is written as. It is an ordinary party's paper that is
 * already out: filed under the party's stored name, with the library's words or link as they stand now, the code's
 * site with the print off, who signs and for whom, and a signing link of its own. A form's row names its library
 * paper and the table's own trigger gives it the form, as it does for a send. Whoever showed the code is kept as the link's
 * maker, so the signed notice of step 2 reaches them with no other change.
 */
export function walkUpPaperRow(args: {
  code: SigningCodeRow
  paper: CodeLibraryPaper
  entry: WalkUpEntry
  /** The contact the paper is filed under, and the company on file's own name when the typed one matched it. */
  party: { contactId: string; nameOnFile: string | null }
  tokenHash: string
  expiresAtIso: string
  nowIso: string
  lineageId: string
}): Record<string, string | number | boolean | null> {
  const { code, paper, entry, party } = args
  const partyName = paperWord(party.nameOnFile) ?? entry.company ?? entry.name
  const words = (paper.book_body_html ?? '').trim() ? paper.book_body_html : null
  const link = (paper.canonical_document_url ?? '').trim() || null
  return {
    person_name: `${PARTY_PAPER_PREFIX}${party.contactId}`,
    party_contact_id: party.contactId,
    party_name: partyName,
    document_name: paper.document_name,
    contract_lineage_id: args.lineageId,
    lineage_version: 1,
    supersedes_person_contract_document_id: null,
    status: 'sent',
    sent_at: args.nowIso,
    signing_body_html: words,
    signing_body_format: (paper.book_body_format ?? '').trim() || 'html',
    canonical_document_url: link,
    applied_contract_template_document_id: paper.id,
    site_development_id: code.site_development_id,
    site_address_key: code.site_address_key,
    site_address: code.site_address_key ? code.site_address : null,
    site_prints_address: false,
    signer_name: entry.name,
    signer_title: entry.title,
    signing_for: sameWords(partyName, entry.name) ? null : partyName,
    signer_email: entry.email,
    signer_phone: entry.mobile,
    public_token_hash: args.tokenHash,
    public_token_expires_at: args.expiresAtIso,
    link_made_by: code.shown_by,
    link_made_at: args.nowIso,
    signing_code_id: code.id,
    signing_code_person_key: entry.key,
  }
}

/** When a walk-up's own link ends. */
export function walkUpLinkExpiresAt(nowMs: number): string {
  return new Date(nowMs + SIGNING_CODE_LINK_DAYS * 86400000).toISOString()
}

// ── What the public page is told ──────────────────────────────────────────────────────────────────────────────────────

/** What the first public page reads of a code that works: our company, who shows it and the paper's name. Nothing else. */
export interface SigningCodePublicFacts {
  company: string
  shown_by: string | null
  document_name: string
  document_name_es: string | null
  /** True when the paper prints the signer's title, so the page asks for one. */
  asks_title: boolean
  /** True, and only then carried, when the code has made every paper it may: the page says so as it opens (punch list #458). */
  full?: true
}

/**
 * The facts of a live code for the public page. It names our company, the person who showed the code by the name the
 * app has for them, the paper, and whether the paper prints the signer's title. It never carries the site, the job, a
 * customer, a count or an id.
 */
export function signingCodePublicFacts(args: { company: string; shownByName: string | null | undefined; paper: Pick<CodeLibraryPaper, 'document_name' | 'name_es'>; asksTitle?: boolean; full?: boolean }): SigningCodePublicFacts {
  return {
    company: text(args.company),
    shown_by: paperWord(args.shownByName),
    document_name: text(args.paper.document_name),
    document_name_es: paperWord(args.paper.name_es),
    asks_title: args.asksTitle === true,
    ...(args.full === true ? { full: true as const } : {}),
  }
}
