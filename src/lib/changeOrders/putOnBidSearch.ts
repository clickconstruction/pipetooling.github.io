/**
 * The words typed under *Which bid is this change order for?* (punch list #491, PR 3), read into what the bids are
 * asked (finding 1072).
 *
 * A bid's number is kept bare (`651`) and printed with its trade's prefix (`BP651`), which is how the search's own
 * rows read. The search asked the database for the typed words inside the bare number, so `BP651` found nothing and
 * `651` found the bid. This kernel reads a printed number back into its bare one, so the bids are also asked for the
 * number alone, and then keeps a row found that way only when its own printed number holds what was typed. `BP651`
 * finds BP651 and never an electrical bid numbered 651.
 *
 * Pure. The read is `searchBidsToPutOn` in `changeOrderOnJobIo.ts`. Not one of the kernels the edge copies.
 */
import { DEFAULT_BID_LEDGER_PREFIX, bidNumberMatchesQuery, type LedgerPrefixMap } from '../ledgerDisplayPrefixes'

/** The fewest letters the search reads. */
export const PUT_ON_BID_MIN_LETTERS = 2
/** The most rows the search lists. */
export const PUT_ON_BID_LIST = 8
/** The most rows read when a printed number was typed, so the rows of other trades it drops do not crowd out the bid. */
export const PUT_ON_BID_READ_WITH_NUMBER = 40

export type PutOnBidAsk = {
  /** The words as typed, trimmed: asked of the bid's name and of its bare number. */
  words: string
  /** The bare number under a printed one (`651` of `BP651`), or null when no trade's prefix leads the words. */
  number: string | null
}

/** A bare number after a prefix: it starts with a digit and holds nothing a filter reads as its own. */
const BARE_NUMBER = /^\d[0-9a-z-]*$/

/**
 * What to ask the bids for the words typed, or null under two letters. `BP651`, `bp 651` and `BP-651` carry the
 * number 651 when BP is a trade's bid prefix; `651` and `Maple` carry none.
 */
export function putOnBidAsk(query: string, prefixes: LedgerPrefixMap): PutOnBidAsk | null {
  const words = (query ?? '').trim()
  if (words.length < PUT_ON_BID_MIN_LETTERS) return null
  const squashed = words.toLowerCase().replace(/\s+/g, '')
  const known = [...new Set([DEFAULT_BID_LEDGER_PREFIX, ...Object.values(prefixes).map((p) => p.bid)].map((p) => (p ?? '').trim().toLowerCase()).filter(Boolean))].sort((a, b) => b.length - a.length)
  for (const prefix of known) {
    if (!squashed.startsWith(prefix)) continue
    const rest = squashed.slice(prefix.length).replace(/^[#-]+/, '')
    if (BARE_NUMBER.test(rest)) return { words, number: rest }
  }
  return { words, number: null }
}

/**
 * The rows the search lists, of the rows read. A row is kept when its name holds the words, or its number does, bare
 * or printed with its own trade's prefix. So a row read for the bare number alone stays only under the prefix typed.
 */
export function putOnBidRows<B extends { bid_number?: string | null; project_name?: string | null; service_type_id?: string | null }>(rows: ReadonlyArray<B>, ask: PutOnBidAsk, prefixes: LedgerPrefixMap): B[] {
  const words = ask.words.toLowerCase()
  const squashed = words.replace(/\s+/g, '').replace(/[#-]/g, '')
  return rows.filter((b) => (b.project_name ?? '').toLowerCase().includes(words) || bidNumberMatchesQuery(b, ask.words, prefixes) || bidNumberMatchesQuery(b, squashed, prefixes)).slice(0, PUT_ON_BID_LIST)
}
