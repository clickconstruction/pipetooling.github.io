/**
 * The day's list of bids at *Done for the day* (punch list #473, step 4). The break is already over when this is
 * asked: the bar ends it first. This reads the person's day and, where the day holds a bid, draws the clock out's
 * list in a window with one press that keeps it. A day with no bid (an estimator's too, finding 866), a read that
 * fails and a window closed unkept all end the ask with nothing drawn. The rule and the words are
 * `lib/clock/doneForTheDay.ts`; the list itself is the clock out's own (`ClockOutBidDay`, `useClockOutBidDay`), and
 * the window is `BidDayKeepWindow`, which the Job Mode header's count opens too.
 */
import { useEffect, useMemo, useState } from 'react'
import { BidDayKeepWindow, type BidDayKeepWindowWords } from './BidDayKeepWindow'
import { useClockOutBidDay, type BidDayPick } from '../../hooks/useClockOutBidDay'
import {
  DONE_LIST_CLOSE_LABEL,
  DONE_LIST_KEEPING_LABEL,
  DONE_LIST_LEAD,
  DONE_LIST_NOT_KEPT_LEAD,
  DONE_LIST_OFFICE_WORDS,
  DONE_LIST_TITLE,
  doneListKeepLabel,
  doneListKeptToast,
  doneListLaterWords,
  doneListStep,
} from '../../lib/clock/doneForTheDay'
import { fetchWorkingBoardClockBidPicks } from '../../lib/fetchWorkingBoardClockBidPicks'
import type { LedgerPrefixMap } from '../../lib/ledgerDisplayPrefixes'

type Props = {
  userId: string
  role: string | null | undefined
  /** The clock bar's own, so the list names a bid as the bar does. */
  prefixMap: LedgerPrefixMap
  /** *Done for the day* was pressed. The day is read while this is true. */
  asked: boolean
  /** The ask is over: the list was kept, the window was closed, or there was nothing to draw. */
  onClose: () => void
}

export function DoneForTheDayBidDay({ userId, role, prefixMap, asked, onClose }: Props) {
  const [boardPicks, setBoardPicks] = useState<BidDayPick[]>([])
  const bidDay = useClockOutBidDay({ open: asked, userId: asked ? userId : null, role, prefixMap, boardPicks })

  useEffect(() => {
    if (!asked) return
    let stale = false
    void fetchWorkingBoardClockBidPicks(userId)
      .then((picks) => {
        if (!stale) setBoardPicks(picks)
      })
      .catch(() => {
        /* no chips from the board: the list itself still draws */
      })
    return () => {
      stale = true
    }
  }, [asked, userId])

  const step = doneListStep({ asked, failed: bidDay.failed, read: bidDay.workDate !== '', empty: bidDay.list.empty })

  // Nothing to draw: the day could not be read, or it holds no bid. The day is ended already, so the ask just ends.
  useEffect(() => {
    if (step === 'none') onClose()
  }, [step, onClose])

  const words = useMemo<BidDayKeepWindowWords>(
    () => ({
      title: DONE_LIST_TITLE,
      lead: DONE_LIST_LEAD,
      officeWords: DONE_LIST_OFFICE_WORDS,
      closeLabel: DONE_LIST_CLOSE_LABEL,
      keepingLabel: DONE_LIST_KEEPING_LABEL,
      keepLabel: doneListKeepLabel,
      keptToast: doneListKeptToast,
      notKeptLead: DONE_LIST_NOT_KEPT_LEAD,
      later: doneListLaterWords(role),
    }),
    [role],
  )

  if (step !== 'list') return null
  return <BidDayKeepWindow words={words} bidDay={bidDay} boardPicks={boardPicks} testId="done-for-the-day-bids" onClose={onClose} />
}
