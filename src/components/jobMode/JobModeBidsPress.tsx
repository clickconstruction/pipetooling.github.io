/**
 * The Job Mode header's count of the day's bids, as a press (punch list #469). 'Bids · 3' stands where the job's
 * name was while the clock is on the office job or on no job. A press opens the day's list in a window, read when
 * it opens, with one press that keeps it. The card holds whether the window is open. The rule and the words are `lib/jobMode/jobModeBids.ts`; the count is
 * `useJobModeBids`; the window is the clock's own `BidDayKeepWindow`.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { BidDayKeepWindow, type BidDayKeepWindowWords } from '../clock/BidDayKeepWindow'
import { useClockOutBidDay, type BidDayPick } from '../../hooks/useClockOutBidDay'
import { fetchWorkingBoardClockBidPicks } from '../../lib/fetchWorkingBoardClockBidPicks'
import {
  JOB_MODE_BIDS_CLOSE_LABEL,
  JOB_MODE_BIDS_KEEPING_LABEL,
  JOB_MODE_BIDS_LEAD,
  JOB_MODE_BIDS_NOT_KEPT_LEAD,
  JOB_MODE_BIDS_NOT_READ,
  JOB_MODE_BIDS_OFFICE_WORDS,
  JOB_MODE_BIDS_READING,
  JOB_MODE_BIDS_TITLE,
  jobModeBidsKeepLabel,
  jobModeBidsKeptToast,
  type JobModeBidsHeader,
} from '../../lib/jobMode/jobModeBids'
import type { LedgerPrefixMap } from '../../lib/ledgerDisplayPrefixes'

const WORDS: BidDayKeepWindowWords = {
  title: JOB_MODE_BIDS_TITLE,
  lead: JOB_MODE_BIDS_LEAD,
  officeWords: JOB_MODE_BIDS_OFFICE_WORDS,
  closeLabel: JOB_MODE_BIDS_CLOSE_LABEL,
  keepingLabel: JOB_MODE_BIDS_KEEPING_LABEL,
  keepLabel: jobModeBidsKeepLabel,
  keptToast: jobModeBidsKeptToast,
  notKeptLead: JOB_MODE_BIDS_NOT_KEPT_LEAD,
  later: '',
}

type Props = {
  header: JobModeBidsHeader
  /** The header's own look for a job's line, so the count reads as the line it stands in for. */
  nameStyle: CSSProperties
  onPress: () => void
}

/** The count, as a press. The card holds the window, so a reload that redraws the header leaves it open. */
export function JobModeBidsPress({ header, nameStyle, onPress }: Props) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={header.pressLabel}
      onClick={onPress}
      data-testid="job-mode-bids-press"
      style={{
        ...nameStyle,
        minHeight: 44,
        padding: '0 0.75rem',
        border: 'none',
        background: 'none',
        fontFamily: 'inherit',
        cursor: 'pointer',
        textDecoration: 'underline',
        textDecorationStyle: 'dotted',
        textUnderlineOffset: '0.2em',
      }}
    >
      {header.title} <span aria-hidden>›</span>
    </button>
  )
}

/** The day's list, read when the window opens. */
export function JobModeBidsWindow({ userId, role, prefixMap, onClose }: { userId: string; role: string | null | undefined; prefixMap: LedgerPrefixMap; onClose: () => void }) {
  const [boardPicks, setBoardPicks] = useState<BidDayPick[]>([])
  const bidDay = useClockOutBidDay({ open: true, userId, role, prefixMap, boardPicks })

  useEffect(() => {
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
  }, [userId])

  const inPlaceOfList = useMemo(() => (bidDay.failed ? JOB_MODE_BIDS_NOT_READ : bidDay.workDate === '' ? JOB_MODE_BIDS_READING : null), [bidDay.failed, bidDay.workDate])
  return <BidDayKeepWindow words={WORDS} bidDay={bidDay} boardPicks={boardPicks} inPlaceOfList={inPlaceOfList} testId="job-mode-bids" onClose={onClose} />
}
