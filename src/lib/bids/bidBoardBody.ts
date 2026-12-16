/**
 * What the Bid Board draws under its head (finding 607). A first read of the bids that failed set the board's
 * loaded flag and left it with no rows, so the board drew *No bids yet. New Bid adds the first.* over a read that
 * never answered. An empty list and a list that could not be read are two things: the second draws its reason with
 * a way to read again. Rows already drawn outlive a later read that fails, so the failure shows only while the
 * board has nothing of its own to show. Pure.
 */
export type BidBoardBody = 'reading' | 'failed' | 'empty' | 'rows'

export function bidBoardBody(s: {
  /** True until the first read settles. */
  loading: boolean
  /** Whether the last read of the bids failed. */
  readFailed: boolean
  /** Every bid the board holds, before its search and its filters. */
  total: number
  /** The bids left after the search and the filters. */
  shown: number
}): BidBoardBody {
  if (s.total === 0 && s.loading) return 'reading'
  if (s.total === 0 && s.readFailed) return 'failed'
  return s.shown === 0 ? 'empty' : 'rows'
}

/** The sentence that leads the failed read's reason. */
export const BIDS_READ_FAILED = 'The bids could not be read.'
