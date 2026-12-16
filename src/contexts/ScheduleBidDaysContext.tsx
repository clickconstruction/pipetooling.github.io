import { createContext, useContext } from 'react'
import type { ScheduleBidDayOf } from '../hooks/useScheduleBidDays'

const none: ScheduleBidDayOf = () => null

/**
 * The bids of the days on the Schedule page (punch list #469, step 6), handed to the blocks under it. The page reads
 * once (`useScheduleBidDays`) and a block asks whether it reads as bids. With no provider every block reads as its job.
 */
export const ScheduleBidDaysContext = createContext<ScheduleBidDayOf>(none)

export function useScheduleBlockBidDay(): ScheduleBidDayOf {
  return useContext(ScheduleBidDaysContext)
}
