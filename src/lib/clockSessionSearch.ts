import { formatClockSessionJobOrBidLabel, type ClockSessionRow } from '../types/clockSessions'
import type { LedgerPrefixMap } from './ledgerDisplayPrefixes'

/**
 * Whitespace-separated tokens; every token must appear somewhere in the searchable text (case-insensitive).
 * `more` is text the row draws that the session does not hold, such as the bids of its day drawn as labels.
 */
export function clockSessionMatchesSearch(s: ClockSessionRow, q: string, prefixMap: LedgerPrefixMap, more = ''): boolean {
  const trimmed = q.trim()
  if (!trimmed) return true
  const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true

  const haystack = [
    s.users?.name ?? '',
    s.notes ?? '',
    s.work_date,
    formatClockSessionJobOrBidLabel(s, prefixMap) ?? '',
    more,
  ]
    .join(' ')
    .toLowerCase()

  return tokens.every((t) => haystack.includes(t))
}
