/**
 * The words for a robot's copy that is closed to the person reading it (punch list #468, step 1's call 10).
 *
 * The seal is the server's: `sealed_robot_copy_ids()` answers the copies the caller may not read yet, and a
 * restrictive read policy holds their count rows, prices and notes back (v2.9338). *Open robot bid* on the
 * robot's sheet and the bid picker with *Hide robots* off both reach such a copy, and its tabs then draw with
 * nothing in them. This kernel says why, and what opens it. It decides nothing: the page asks the server.
 */
import { val } from '../valuesInPlace'
import { isZzBidName } from './bidPickerRobots'

/** Only a bid that may be a robot's copy asks the server: it names the bid it was made from, or wears the ZZ name. */
export function mayBeRobotCopy(bid: { twin_source_bid_id?: string | null; project_name?: string | null } | null | undefined): boolean {
  if (!bid) return false
  return !!bid.twin_source_bid_id || isZzBidName(bid.project_name)
}

/** Whether the server's answer names this bid. An answer that is not a list names nothing. */
export function isSealedCopy(bidId: string | null | undefined, sealedIds: unknown): boolean {
  if (!bidId || !Array.isArray(sealedIds)) return false
  return sealedIds.includes(bidId)
}

/** The workflow tabs a sealed copy draws empty: its count rows feed three, its prices two, its notes one. */
export const SEALED_COPY_TABS: ReadonlySet<string> = new Set(['counts', 'takeoffs', 'labor', 'pricing', 'cover-letter', 'submission-followup'])

export const SEALED_COPY_TITLE = 'The robot’s copy is closed for now.'

/** `b482` for a bid number, however it is kept. Empty when the page does not hold the bid the copy was made from. */
export function sealedCopySourceRef(bidNumber: string | number | null | undefined): string {
  const n = String(bidNumber ?? '').trim().replace(/^b/i, '')
  return n ? `b${n}` : ''
}

/** What the copy is, what is closed, and what opens it. The bid it was made from is marked as a value. */
export function sealedCopyWords(sourceRef: string): string[] {
  const bid = sourceRef ? val('bid', sourceRef) : ''
  return [
    bid ? `This is the robot’s copy of ${bid}.` : 'This is a robot’s copy of a bid that is not sent yet.',
    'Its counts, its prices and its notes stay closed so the robot’s number does not sway yours.',
    bid
      ? `They open when ${bid} is sent, or when a best effort is recorded on its Cover Letter.`
      : 'They open when that bid is sent, or when a best effort is recorded on its Cover Letter.',
  ]
}
