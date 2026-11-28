/**
 * The development on the Bid Board (punch list #208, PR 1, v2.6019): the house line under a
 * row's customer, the search by name and the house filter beside the search. The Pipeline's
 * `filterJobsByDevelopment` (`jobsStagesBoard.ts`) is the pattern; these are the bid versions over
 * the board's own rows, so the two boards read a development the same way. The filter's press and
 * its menu are `developments/developmentFilterMenu.ts`, one kernel for both boards.
 */
import { DEVELOPMENT_FILTER_NONE } from '../developments/developmentFilterMenu'
import { getSubmissionSectionKey, type SubmissionSectionSource } from './submissionSections'

/** The embedded `development:development_id(id, name)` join a bid row carries. */
export type BidDevelopmentJoin = { id: string; name: string | null } | null | undefined

/** The slice of a bid row these helpers read. */
export type BidWithDevelopment = { development?: BidDevelopmentJoin }

/** Sentinel for the house filter: only bids WITHOUT a development (the fill-them-in worklist). */
export const BID_BOARD_DEVELOPMENT_FILTER_NONE = DEVELOPMENT_FILTER_NONE

/** A bid's development name as the row prints it: trimmed, or null when the bid has none. */
export function bidDevelopmentName(bid: BidWithDevelopment): string | null {
  const d = bid.development
  if (!d?.id) return null
  return (d.name ?? '').trim() || '—'
}

/**
 * The bids the board draws in one of its sections: every loaded bid but an unsent one archived off
 * the working board, which waits in the Archived window. The house filter's menu counts these, so a
 * row's count is the number of bids the board shows after the pick, and a development whose only
 * bids are archived is not on the list. The rule is the buckets' own (`getSubmissionSectionKey` and
 * the archived-working exclusion).
 */
export function bidsDrawnOnTheBoard<T extends SubmissionSectionSource & { working_board_archived_at?: string | null }>(bids: readonly T[]): T[] {
  return bids.filter((b) => {
    const section = getSubmissionSectionKey(b)
    return section != null && !(section === 'unsent' && b.working_board_archived_at)
  })
}

/** '' / null = every bid; BID_BOARD_DEVELOPMENT_FILTER_NONE = bids without a development; else one development's bids. */
export function filterBidsByDevelopment<T extends BidWithDevelopment>(bids: readonly T[], developmentFilter: string | null): T[] {
  if (!developmentFilter) return [...bids]
  if (developmentFilter === BID_BOARD_DEVELOPMENT_FILTER_NONE) return bids.filter((b) => !b.development?.id)
  return bids.filter((b) => b.development?.id === developmentFilter)
}

/** The board's search matches a bid by its development's name, as the Pipeline's does (v2.1199). */
export function bidMatchesDevelopmentQuery(bid: BidWithDevelopment, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return false
  const name = (bid.development?.name ?? '').trim().toLowerCase()
  return name !== '' && name.includes(q)
}

/** What the house filter's chip and its clear press read: the development's name, or the no-development words. */
export function developmentFilterLabel(developmentFilter: string, options: ReadonlyArray<{ id: string; name: string }>): string {
  if (developmentFilter === BID_BOARD_DEVELOPMENT_FILTER_NONE) return 'No development set'
  return options.find((o) => o.id === developmentFilter)?.name ?? 'Development'
}
