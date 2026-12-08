/**
 * Short first, whole on asking (punch list #484, mend 2, server 0.139.0). Three of the seat's replies were heavy, and
 * a reply lands whole in an agent's window: one `get_bid` measured 31,000 to 63,000 characters, and a person's HR file
 * and its brief 16,000 to 21,000. Each now answers short first. The short reply says what it left out and names the
 * call that answers it, `detail: true` answers the whole reply as it was, and `parts` adds named blocks whole to the
 * short one. Nothing is hidden: the same key reads the same rows either way, and the kernels read what they read before.
 * Pure: no env, no network. Tests: src/lib/devMcp/devMcpShortFirst.test.ts.
 */
import type { Shortened } from './devMcpReplyFit.ts'

export type ShortFirstAsk = { ok: true; detail: boolean; parts: string[] } | { ok: false; error: string }

/**
 * True, or the word "true" (0.140.0). A session that connected before a deploy holds the old list of a verb's
 * arguments, and its client sends an argument it does not know as a word: `detail: "true"` reached the seat from such
 * a session on 2026-12-04 and was read as not asked, so the whole reply could not be had until the session reconnected.
 */
export const asksTrue = (v: unknown): boolean => v === true || (typeof v === 'string' && v.trim().toLowerCase() === 'true')
/** False, or the word "false". */
export const asksFalse = (v: unknown): boolean => v === false || (typeof v === 'string' && v.trim().toLowerCase() === 'false')

/** `parts` as a list of names: a list, or from a client that sends a word, a list written as JSON or names set apart by commas. */
function partNamesAsked(raw: unknown): string[] | null {
  if (Array.isArray(raw)) return raw.every((p) => typeof p === 'string') ? (raw as string[]) : null
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (text.startsWith('[')) {
    try {
      const list: unknown = JSON.parse(text)
      return Array.isArray(list) && list.every((p) => typeof p === 'string') ? (list as string[]) : null
    } catch {
      return null
    }
  }
  return text.split(',')
}

/** What a call asks: the whole reply, or the short one with these blocks. `parts` come back in the reply's own order. */
export function shortFirstAsk(verb: string, args: Record<string, unknown>, partNames: readonly string[]): ShortFirstAsk {
  const detail = asksTrue(args.detail)
  if (args.parts == null) return { ok: true, detail, parts: [] }
  const raw = partNamesAsked(args.parts)
  if (!raw) return { ok: false, error: `${verb}: parts is a list of block names. It takes: ${partNames.join(', ')}.` }
  const asked = new Set(raw.map((p) => p.trim()).filter(Boolean))
  const unknown = [...asked].filter((p) => !partNames.includes(p))
  if (unknown.length > 0) return { ok: false, error: `${verb} has no block named ${unknown.join(', ')}. parts takes: ${partNames.join(', ')}.` }
  return { ok: true, detail, parts: partNames.filter((n) => asked.has(n)) }
}

// ---------------------------------------------------------------------------
// get_bid
// ---------------------------------------------------------------------------

/** The most rows `getBid` reads of each list: one number for the read and for the short reply's words. */
export const BID_LIST_ROWS = { count_rows: 200, pricing_assignments: 200, versions: 50, sends: 50, submission_ledger: 15 } as const

/** The lists `get_bid` reads, in the reply's order, each with the table or RPC behind it and the most rows its read takes. */
export const BID_LISTS: readonly { part: string; from: string; limit: number | null }[] = [
  { part: 'count_rows', from: 'bids_count_rows', limit: BID_LIST_ROWS.count_rows },
  { part: 'pricing_assignments', from: 'bid_pricing_assignments', limit: BID_LIST_ROWS.pricing_assignments },
  { part: 'versions', from: 'bid_versions', limit: BID_LIST_ROWS.versions },
  { part: 'sends', from: 'bid_version_sends', limit: BID_LIST_ROWS.sends },
  { part: 'submission_ledger', from: 'bids_submission_entries', limit: BID_LIST_ROWS.submission_ledger },
  // An RPC's answer, with no limit of its own.
  { part: 'account_strip', from: 'list_bid_job_account_strip', limit: null },
]
export const BID_PARTS: readonly string[] = BID_LISTS.map((l) => l.part)

const isEmpty = (v: unknown): boolean => v == null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0)

/** One list as the short reply answers it: its count, or the reason it could not be read, as the whole reply says it. */
function bidListCount(rows: unknown, list: { part: string; from: string; limit: number | null }): Record<string, unknown> {
  if (!Array.isArray(rows)) return rows && typeof rows === 'object' ? (rows as Record<string, unknown>) : { count: null }
  const out: Record<string, unknown> = { count: rows.length }
  if (list.part === 'submission_ledger' && rows.length > 0) out.newest_at = (rows[0] as Record<string, unknown>).occurred_at ?? null
  if (list.limit != null && rows.length >= list.limit) out.note = `the read stops at ${list.limit} rows, so there may be more: read_rows on ${list.from}, bid_id eq, reads on`
  return out
}

export const bidMore = (emptyColumns: number): string =>
  `This is the short reply: the bid's row without its ${emptyColumns} empty columns, the header, the totals, the change orders and a count of each list. get_bid { bid, detail: true } answers the whole reply as it was. parts: ["count_rows"] adds named lists whole to this reply: ${BID_PARTS.join(', ')}.`

/**
 * `get_bid`, short: the bid's head, its money and a count of each list. A column of the bid's row that holds nothing
 * (null, an empty text, an empty list) is left out and counted; a column that is false stays, since false is a fact.
 * A list asked for in `parts` comes whole under its own name, as the whole reply carries it.
 */
export function bidShortReply(whole: Record<string, unknown>, parts: readonly string[]): Record<string, unknown> {
  const row = (whole.bid && typeof whole.bid === 'object' ? whole.bid : {}) as Record<string, unknown>
  const kept = Object.fromEntries(Object.entries(row).filter(([, v]) => !isEmpty(v)))
  const emptyColumns = Object.keys(row).length - Object.keys(kept).length
  const lists: Record<string, unknown> = {}
  for (const l of BID_LISTS) lists[l.part] = bidListCount(whole[l.part], l)
  const out: Record<string, unknown> = { bid: kept, header: whole.header, totals: whole.totals, lists }
  // The change orders are short already, a line each (punch list #491, PR 9): the short reply carries them whole.
  if (whole.change_orders !== undefined) out.change_orders = whole.change_orders
  for (const l of BID_LISTS) if (parts.includes(l.part)) out[l.part] = whole[l.part]
  out.more = bidMore(emptyColumns)
  return out
}

// ---------------------------------------------------------------------------
// get_case_brief
// ---------------------------------------------------------------------------

/** The blocks the short brief always carries: who, how to read the file, what is in it, and the agent's own notes. */
export const CASE_BRIEF_KEPT = ['person', 'read_as', 'reading', 'manifest', 'shortened', 'held', 'counts', 'agent_notes'] as const
/** The blocks that come on asking, in the brief's own order. */
export const CASE_BRIEF_PARTS: readonly string[] = ['summary', 'entries', 'amendments', 'open_items', 'log', 'engagements', 'matter', 'themes', 'developments', 'narrative', 'evidence', 'documents']

export const CASE_BRIEF_MORE = `This is the short brief: the manifest counts every part of the file and names the call that opens it. Where an open line says a block is "here" or "in this brief", it is in the whole brief. get_case_brief { person, detail: true } answers the whole brief as it was. parts: ["summary", "open_items"] adds named blocks to this reply: ${CASE_BRIEF_PARTS.join(', ')}.`

/** The block a `shortened` note is about: `documents.sections` and `matter.steps and matter.documents` name `documents` and `matter`. */
const noteBlock = (block: string): string => block.split(/[. ]/)[0] ?? block

/**
 * `get_case_brief`, short: the person, the reading rules, the manifest (never shortened), what could not be read, the
 * counts and the first lines of the Agent notes. Every other block comes with `parts`, or whole with `detail: true`.
 * The brief handed in is the one the kernel fitted to the door, so a block asked for is the block the whole brief
 * carries, and `shortened` keeps only the notes about blocks this reply holds.
 */
export function caseBriefShortReply(brief: Record<string, unknown> & { shortened: Shortened | null }, parts: readonly string[]): Record<string, unknown> {
  const here = new Set<string>([...CASE_BRIEF_KEPT, ...parts])
  const out: Record<string, unknown> = {}
  for (const k of CASE_BRIEF_KEPT) if (k in brief) out[k] = brief[k]
  for (const k of CASE_BRIEF_PARTS) if (parts.includes(k) && k in brief) out[k] = brief[k]
  const notes = (brief.shortened?.blocks ?? []).filter((b) => here.has(noteBlock(b.block)))
  out.shortened = brief.shortened && notes.length > 0 ? { why: brief.shortened.why, blocks: notes } : null
  out.more = CASE_BRIEF_MORE
  return out
}

// ---------------------------------------------------------------------------
// get_person_file
// ---------------------------------------------------------------------------

/** What `shortened.why` says when nobody asked for brief: the short reply is the door's default. */
export const PERSON_FILE_SHORT_FIRST_WHY = 'Short first: each line is short and the summary and narrative are sizes. get_person_file { person, detail: true } answers every line and both texts whole, as it was.'

export type PersonFileShortFirst = { ok: true; brief: unknown; short_first: boolean } | { ok: false; error: string }

/**
 * `get_person_file` at the door: `brief`, the short reply the verb already had, is what a call gets unless it asks for
 * the whole file with `detail: true` or `brief: false`. A call that asks for both is refused in words.
 */
export function personFileShortFirst(args: Record<string, unknown>): PersonFileShortFirst {
  const asksChars = args.line_chars != null && args.line_chars !== ''
  const asksBrief = asksTrue(args.brief) || asksChars
  const detail = asksTrue(args.detail)
  if (detail && asksBrief) return { ok: false, error: 'get_person_file: detail: true answers every line whole, and brief or line_chars answers each line short. Ask for one.' }
  if (detail || asksFalse(args.brief)) return { ok: true, brief: false, short_first: false }
  // The kernel reads brief as a boolean: a word that asked for it goes on as true.
  if (asksBrief) return { ok: true, brief: asksTrue(args.brief) ? true : args.brief, short_first: false }
  return { ok: true, brief: true, short_first: true }
}
