/**
 * The Bid Board's read of the job each bid became (punch list #306, PR 6): `bid_board_job_doors`, a chunk of bids a
 * call. The function answers only for a bid the caller reads, and nothing of the job but its id, number, Drive folder
 * link and photo count. Browser io, not pure. The rules are `bidBoardJobDoors.ts`.
 */
import { supabase } from '../supabase'
import { indexJobDoors, type BidJobDoor, type BidJobDoorRow } from './bidBoardJobDoors'

const CHUNK = 200

/** The doors of these bids, by bid. Throws when a read fails: the caller draws no J pair and the board still stands. */
export async function loadBidBoardJobDoors(bidIds: ReadonlyArray<string>): Promise<Map<string, BidJobDoor>> {
  const ids = [...new Set(bidIds.filter(Boolean))]
  const rows: BidJobDoorRow[] = []
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await supabase.rpc('bid_board_job_doors' as never, { p_bid_ids: ids.slice(i, i + CHUNK) } as never)
    if (error) throw error
    rows.push(...((data ?? []) as BidJobDoorRow[]))
  }
  return indexJobDoors(rows)
}
