/**
 * The Document builder's link: the same visitor twice, and a try at a closed link (punch list #416, parts 4 and 5).
 *
 * Every open of a link is kept. Until now each read as its own line, and nothing said that two were the same person.
 * Two things tie opens together, by Taunya's calls of 2026-11-24:
 *
 *   - **A mark in the browser.** The link's page makes random letters on its first open, keeps them in that browser
 *     and sends them with every open. One mark a browser, across links. The same mark is the same browser.
 *   - **A match on what is kept.** With no mark to go by, opens whose browser, language, time zone and screen all
 *     match read as one visitor, and the card says *looks like*. It catches a return after the mark was lost: a
 *     private window, cleared data. It also reads two people with the same phone in one office as one.
 *
 * No script reads how a device draws or which fonts it has. Nothing ties a phone to a laptop.
 *
 * An account is kept by the account alone, as before, and takes no mark. A try at a link that is off opens nothing
 * and is kept as a try, so the office knows someone still holds an old link.
 *
 * `document-builder-link` alone bundles this file. The rows' older rules stay in `documentBuilderLink.ts`, which
 * `document-builder-send` bundles too, so a change here is one function's deploy.
 *
 * Pure: no Deno, no database, no clock.
 */
import { documentBuilderLinkAgentWords, documentBuilderLinkOpenRow } from './documentBuilderLink.ts'

/** How many of a link's newest opens are read to group them. The card says so when there are more. */
export const DOCUMENT_BUILDER_LINK_OPENS_READ = 500
/** How many visitors the tab is handed, and how many of each one's own opens. */
export const DOCUMENT_BUILDER_LINK_VISITORS_SHOWN = 30
export const DOCUMENT_BUILDER_LINK_VISITOR_OPENS_SHOWN = 20
/** A link stops keeping tries past this many: an old code in a loop writes no more rows. */
export const DOCUMENT_BUILDER_LINK_TRIES_KEPT = 500

const MARK = /^[A-Za-z0-9_-]{16,64}$/

/** The browser's mark as the page sent it, or null when it sent none or something that is not one. */
export function documentBuilderLinkVisitor(raw: unknown): string | null {
  return typeof raw === 'string' && MARK.test(raw) ? raw : null
}

type OpenInput = { linkId: string; viewer: 'outside' | 'staff' | 'preview'; userId: string | null; revision: number; ip: string | null; agent: string | null; device: unknown; visitor: unknown }

/** The row one open writes, with the browser's mark. A mark is kept only for someone outside with no account. */
export function documentBuilderLinkVisitRow(input: OpenInput) {
  const row = documentBuilderLinkOpenRow(input)
  return { ...row, visitor: input.viewer === 'outside' && input.userId == null ? documentBuilderLinkVisitor(input.visitor) : null, tried_closed: false }
}

/** The row a try at a closed link writes. It was shown nothing, so it names no revision. */
export function documentBuilderLinkTryRow(input: Omit<OpenInput, 'revision'>) {
  return { ...documentBuilderLinkVisitRow({ ...input, revision: 0 }), revision: null, tried_closed: true }
}

/** One open as the function read it, with who it was. */
export type DocumentBuilderLinkOpenRead = {
  at: string
  viewer: 'outside' | 'staff' | 'preview'
  userId: string | null
  name: string | null
  ip: string | null
  agent: string | null
  device: Record<string, string>
  visitor: string | null
}

/** Something else a visitor's browser opened: another job's sheet, or a builder. */
export type DocumentBuilderLinkAlso = { kind: 'sheet'; job: string } | { kind: 'builder'; builder: string }

/** One visitor of a link: who, how often, when, and why several opens read as one. */
export type DocumentBuilderLinkVisitor = {
  kind: 'outside' | 'account' | 'preview'
  /** The account's name, when there is one. */
  name: string | null
  /** Why more than one open reads as this one visitor: the same mark, or matching details. Null for an account, and for one open. */
  match: 'mark' | 'details' | null
  times: number
  firstAt: string
  lastAt: string
  /** The browser in a few words and its time zone, from the newest open. Empty for an account. */
  browser: string
  timeZone: string
  /** How many addresses the opens came from, and the address when it is one. */
  addresses: number
  ip: string | null
  /** The visitor's own opens, newest first, cut to what the tab is handed. */
  opens: Array<{ at: string; ip: string | null }>
  also: DocumentBuilderLinkAlso[]
}

/** A visitor as grouped, with the marks it was grouped by. The marks never leave the function. */
export type DocumentBuilderLinkVisitorGrouped = DocumentBuilderLinkVisitor & { marks: string[] }

/**
 * What ties an open with no mark to another: the browser in a few words, its language, time zone, screen and
 * platform. Empty when the open carried too little to go by, and such an open is its own visitor.
 */
export function documentBuilderLinkDetailsKey(open: Pick<DocumentBuilderLinkOpenRead, 'agent' | 'device'>): string {
  const browser = documentBuilderLinkAgentWords(open.agent)
  const d = open.device
  if (!browser || !d.screen || !(d.language || d.timeZone)) return ''
  return [browser, d.language ?? '', d.timeZone ?? '', d.screen, d.platform ?? '', d.touch ?? ''].join('|')
}

/**
 * The opens grouped into visitors, newest visitor first. An account is one visitor. Someone outside is grouped by
 * the browser's mark, and groups whose details match are joined: a second mark, or no mark, on what looks like the
 * same device.
 */
export function groupDocumentBuilderLinkVisitors(opens: ReadonlyArray<DocumentBuilderLinkOpenRead>): DocumentBuilderLinkVisitorGrouped[] {
  // 1. Each open's first group: its account, the preview, its mark, or itself.
  const firstKey = (o: DocumentBuilderLinkOpenRead, i: number): string => {
    if (o.userId) return `account:${o.userId}`
    if (o.viewer === 'preview') return 'preview'
    if (o.viewer === 'staff') return 'staff'
    return o.visitor ? `mark:${o.visitor}` : `open:${i}`
  }
  const keys = opens.map(firstKey)
  // 2. Groups of someone outside whose details match are one visitor.
  const parent = new Map<string, string>()
  const find = (k: string): string => {
    let at = k
    while (parent.has(at) && parent.get(at) !== at) at = parent.get(at) as string
    return at
  }
  const byDetails = new Map<string, string>()
  opens.forEach((o, i) => {
    const key = keys[i] as string
    if (!parent.has(key)) parent.set(key, key)
    if (o.viewer !== 'outside' || o.userId) return
    const details = documentBuilderLinkDetailsKey(o)
    if (!details) return
    const seen = byDetails.get(details)
    if (seen === undefined) byDetails.set(details, key)
    else if (find(seen) !== find(key)) parent.set(find(key), find(seen))
  })
  // 3. One visitor a group.
  const groups = new Map<string, { opens: DocumentBuilderLinkOpenRead[]; firstKeys: Set<string> }>()
  opens.forEach((o, i) => {
    const root = find(keys[i] as string)
    const g = groups.get(root) ?? { opens: [], firstKeys: new Set<string>() }
    g.opens.push(o)
    g.firstKeys.add(keys[i] as string)
    groups.set(root, g)
  })
  const out: DocumentBuilderLinkVisitorGrouped[] = []
  for (const g of groups.values()) {
    const sorted = [...g.opens].sort((a, b) => b.at.localeCompare(a.at))
    const newest = sorted[0] as DocumentBuilderLinkOpenRead
    const oldest = sorted[sorted.length - 1] as DocumentBuilderLinkOpenRead
    const account = newest.userId != null || newest.viewer === 'staff'
    const kind: DocumentBuilderLinkVisitor['kind'] = account ? 'account' : newest.viewer === 'preview' ? 'preview' : 'outside'
    const marks = [...new Set(sorted.map((o) => o.visitor).filter((m): m is string => m != null))]
    const ips = [...new Set(sorted.map((o) => o.ip).filter((ip): ip is string => ip != null && ip !== ''))]
    out.push({
      kind,
      name: account ? sorted.map((o) => o.name).find((n) => n != null && n !== '') ?? null : null,
      match: kind !== 'outside' || sorted.length < 2 ? null : g.firstKeys.size > 1 ? 'details' : 'mark',
      times: sorted.length,
      firstAt: oldest.at,
      lastAt: newest.at,
      browser: kind === 'outside' ? documentBuilderLinkAgentWords(newest.agent) : '',
      timeZone: kind === 'outside' ? (newest.device.timeZone ?? '') : '',
      addresses: kind === 'outside' ? ips.length : 0,
      ip: kind === 'outside' && ips.length === 1 ? (ips[0] as string) : null,
      opens: sorted.slice(0, DOCUMENT_BUILDER_LINK_VISITOR_OPENS_SHOWN).map((o) => ({ at: o.at, ip: kind === 'outside' ? o.ip : null })),
      also: [],
      marks,
    })
  }
  return out.sort((a, b) => b.lastAt.localeCompare(a.lastAt) || b.times - a.times)
}

/** Tries at a closed link of the same sheet or builder: how many, and the newest. */
export type DocumentBuilderLinkTries = { count: number; lastAt: string }

/** Who opened a link, grouped, as the tab is handed it. `opensRead` is how many opens the groups were made from. */
export type DocumentBuilderLinkVisits = {
  visitors: DocumentBuilderLinkVisitor[]
  visitorsTotal: number
  opensRead: number
  opensTotal: number
  tries: DocumentBuilderLinkTries | null
}

/** What the tab is handed: the visitors with their marks taken off, cut to how many it shows. */
export function documentBuilderLinkVisits(grouped: ReadonlyArray<DocumentBuilderLinkVisitorGrouped>, opensRead: number, opensTotal: number, tries: DocumentBuilderLinkTries | null): DocumentBuilderLinkVisits {
  const visitors = grouped.slice(0, DOCUMENT_BUILDER_LINK_VISITORS_SHOWN).map((v): DocumentBuilderLinkVisitor => {
    const { marks: _marks, ...rest } = v
    return rest
  })
  return { visitors, visitorsTotal: grouped.length, opensRead, opensTotal: Math.max(opensTotal, opensRead), tries: tries && tries.count > 0 ? tries : null }
}

// ---------------------------------------------------------------------------------------------------------------
// The tab's side: the answer read, and its words.
// ---------------------------------------------------------------------------------------------------------------

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)

function alsoFrom(raw: unknown): DocumentBuilderLinkAlso[] {
  if (!Array.isArray(raw)) return []
  const out: DocumentBuilderLinkAlso[] = []
  for (const one of raw) {
    if (!isRecord(one)) continue
    if (one.kind === 'sheet' && text(one.job).trim()) out.push({ kind: 'sheet', job: text(one.job).trim() })
    else if (one.kind === 'builder' && text(one.builder)) out.push({ kind: 'builder', builder: text(one.builder) })
  }
  return out
}

function visitorFrom(raw: unknown): DocumentBuilderLinkVisitor | null {
  if (!isRecord(raw) || !text(raw.firstAt) || !text(raw.lastAt) || count(raw.times) < 1) return null
  const kind = raw.kind === 'account' || raw.kind === 'preview' ? raw.kind : 'outside'
  const opens = Array.isArray(raw.opens) ? raw.opens.filter(isRecord).filter((o) => text(o.at)).map((o) => ({ at: text(o.at), ip: text(o.ip) || null })) : []
  return {
    kind,
    name: text(raw.name).trim() || null,
    match: raw.match === 'mark' || raw.match === 'details' ? raw.match : null,
    times: count(raw.times),
    firstAt: text(raw.firstAt),
    lastAt: text(raw.lastAt),
    browser: text(raw.browser),
    timeZone: text(raw.timeZone),
    addresses: count(raw.addresses),
    ip: text(raw.ip) || null,
    opens,
    also: alsoFrom(raw.also),
  }
}

/** The grouped visitors out of the function's answer. Null from an older function, and the card then lists each open. */
export function documentBuilderLinkVisitsFrom(raw: unknown): DocumentBuilderLinkVisits | null {
  if (!isRecord(raw) || !Array.isArray(raw.visitors)) return null
  const visitors = raw.visitors.map(visitorFrom).filter((v): v is DocumentBuilderLinkVisitor => v != null)
  const opens = visitors.reduce((n, v) => n + v.times, 0)
  const tries = isRecord(raw.tries) && count(raw.tries.count) > 0 && text(raw.tries.lastAt) ? { count: count(raw.tries.count), lastAt: text(raw.tries.lastAt) } : null
  return { visitors, visitorsTotal: Math.max(count(raw.visitorsTotal), visitors.length), opensRead: Math.max(count(raw.opensRead), opens), opensTotal: Math.max(count(raw.opensTotal), count(raw.opensRead), opens), tries }
}

const times = (n: number): string => (n === 1 ? '1 time' : `${n} times`)

export type DocumentBuilderLinkVisitorWords = {
  who: string
  times: string
  /** The first and the last day. The same when every open was on one day. */
  firstDay: string
  lastDay: string
  chip: { tone: 'same' | 'like' | 'account'; words: string } | null
  detail: string
}

/** One visitor in words. `day` says an instant as the office's day. */
export function documentBuilderLinkVisitorWords(v: DocumentBuilderLinkVisitor, day: (iso: string) => string): DocumentBuilderLinkVisitorWords {
  const who = v.kind === 'preview' ? "The office's preview" : v.kind === 'account' ? (v.name ?? 'Someone signed in') : 'Someone with no account'
  const chip: DocumentBuilderLinkVisitorWords['chip'] =
    v.kind === 'account' ? { tone: 'account', words: 'Has an account' } : v.match === 'mark' ? { tone: 'same', words: 'Same browser' } : v.match === 'details' ? { tone: 'like', words: 'Looks like the same device' } : null
  const from = v.kind !== 'outside' ? '' : v.addresses === 1 && v.ip ? v.ip : v.addresses > 1 ? `from ${v.addresses} addresses` : ''
  return { who, times: times(v.times), firstDay: day(v.firstAt), lastDay: day(v.lastAt), chip, detail: [from, v.browser, v.timeZone].filter(Boolean).join(' · ') }
}

/** What else a visitor's browser opened, as one line. `builderName` says a builder by its name in the app. Empty when nothing. */
export function documentBuilderLinkAlsoWords(also: ReadonlyArray<DocumentBuilderLinkAlso>, builderName: (key: string) => string): string {
  const things = [...new Set(also.map((a) => (a.kind === 'sheet' ? `the sheet for ${a.job}` : `the ${builderName(a.builder)} builder`)))]
  if (things.length === 0) return ''
  const list = things.length === 1 ? things[0] : `${things.slice(0, -1).join(', ')} and ${things[things.length - 1]}`
  return `This browser also opened ${list}.`
}

export const DOCUMENT_BUILDER_LINK_VISITOR_WORDS = {
  show: 'Show each open',
  hide: 'Hide each open',
  /** Under the list, once: what the two chips mean. */
  same: 'Same browser means the browser kept the mark the link\u2019s page left on its first open.',
  like: 'Looks like the same device means no mark matched, and the browser, language, time zone and screen all do.',
  triesFine: 'A try opens nothing. It is kept so you know someone still holds an old link.',
  /** On the page a link opens. */
  noted: 'We note when this page is opened.',
} as const

/** The line for tries at a closed link. `day` says an instant as the office's day. */
export function documentBuilderLinkTriesWords(tries: DocumentBuilderLinkTries, day: (iso: string) => string): { times: string; lastDay: string } {
  return { times: times(tries.count), lastDay: day(tries.lastAt) }
}

/** The line over the visitors: how many visitors and how many opens, and how many opens they were made from when not all. */
export function documentBuilderLinkVisitsCount(visits: DocumentBuilderLinkVisits): { visitors: string; opens: string; partial: string } {
  const v = visits.visitorsTotal
  return {
    visitors: v === 1 ? '1 visitor' : `${v} visitors`,
    opens: visits.opensTotal === 1 ? '1 open' : `${visits.opensTotal} opens`,
    partial: visits.opensTotal > visits.opensRead ? `Grouped from the newest ${visits.opensRead} opens.` : visits.visitorsTotal > visits.visitors.length ? `The newest ${visits.visitors.length} visitors are below.` : '',
  }
}
