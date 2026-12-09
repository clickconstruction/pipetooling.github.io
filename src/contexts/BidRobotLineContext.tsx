/**
 * The robot line at the head of a bid's tabs (punch list #468, step 3). The Bids page knows the robots; the
 * title every workflow tab mounts (`BidWorkflowTabTitleWithPreview`) does not. The page hands the line down
 * here, by bid id, so no tab's props change. Outside the page the slot draws nothing.
 */
import { createContext, useContext, type ReactNode } from 'react'

type BidRobotLineSlot = (bidId: string) => ReactNode

const BidRobotLineContext = createContext<BidRobotLineSlot | null>(null)

export function BidRobotLineProvider({ slot, children }: { slot: BidRobotLineSlot; children: ReactNode }) {
  return <BidRobotLineContext.Provider value={slot}>{children}</BidRobotLineContext.Provider>
}

/**
 * The robot line of the bid, or nothing where no page hands one down or the bid has none. Its box is laid out by
 * the `[data-bid-head-robot-line]` rules in `src/index.css` (finding 1057): a line of its own under the whole
 * title row, the words no wider than 34rem, and no box at all when the line inside draws nothing, which only the
 * line itself knows.
 */
export function BidRobotLineSlot({ bidId }: { bidId: string }) {
  const slot = useContext(BidRobotLineContext)
  const line = slot ? slot(bidId) : null
  return line ? <div data-bid-head-robot-line>{line}</div> : null
}
