import { bidDayKeptWords, bidDayMarksFromKept, bidDayPressLabel, buildBidDayList, readBidDay, worksOnBids, type BidDayPayload } from '../clock/bidDay'
import { bidDayJobWords } from '../clock/bidDayLabels'

/**
 * The bids of the day so far on the Job Mode card (punch list #469, the Job Mode step).
 *
 * The owner, 2026-12-02: a day spent on bids is to look like the bids worked on, not like the office job the clock
 * was on. People → Hours reads a day's *kept* list for that. A list is kept at clock out, and after a clock out
 * this card shows no session, so the kept rule would almost never change its header. The person's answers of
 * 2026-12-03 settle it: while the clock is on the office job, or on no job, the header counts the bids of the day
 * so far from the person's own list, kept or not. The number is the one clock out would offer to keep, and a kept
 * list wins once there is one. A press on it opens the list in a window.
 *
 * It changes what the card says and nothing about where the hours are costed. The read is the person's own day.
 */

type Session = {
  role: string | null | undefined
  /** The open session's id, or null with no clock running. */
  sessionId: string | null
  /** The session is on a bid: it names its bid already. */
  onBid: boolean
  /** The job the session is on, or null. */
  jobId: string | null
}

/** Whether the office job's id is worth reading: a session on some job, for a role that works on bids. */
export function jobModeBidsNeedsOffice(input: Session): boolean {
  return worksOnBids(input.role) && !!input.sessionId && !input.onBid && input.jobId != null
}

/**
 * Whether the card reads the person's day. Only for a role that works on bids, only with the clock running, and
 * only on the office job or on no job. `officeJobId` is undefined until it is read, and null when there is none.
 */
export function jobModeBidsAsked(input: Session & { officeJobId: string | null | undefined }): boolean {
  if (!worksOnBids(input.role) || !input.sessionId || input.onBid) return false
  if (input.jobId == null) return true
  return input.officeJobId != null && input.jobId === input.officeJobId
}

/**
 * The number the header says: the bids the person changed today, with what an earlier keep of the day put on or
 * took off. It is the clock out's own count (`BidDayList.keptCount`), so the card and the clock out never disagree.
 * A bid that was only opened is not counted.
 */
export function bidsSoFar(payload: BidDayPayload | null | undefined): number {
  if (!payload) return 0
  return buildBidDayList(readBidDay(payload), bidDayMarksFromKept(payload.kept), [], { nameOf: () => '' }).keptCount
}

export type JobModeBidsHeader = {
  /** 'Bids · 3', where the job's name was. */
  title: string
  /** 'On JP000 · Office', where the address was. */
  under: string
  /** What the press says to a screen reader: 'Bids · 3. Open your bids today.' */
  pressLabel: string
}

export const JOB_MODE_BIDS_NO_JOB = 'Clocked in with no job'

/** The header in place of the job's own, or null to leave the job's words: not asked, not read yet, or no bid yet. */
export function jobModeBidsHeader(input: { asked: boolean; bids: number | null; jobLabel: string | null }): JobModeBidsHeader | null {
  if (!input.asked || input.bids == null) return null
  // Asked already means the office job or no job, so the rule's own office check is met by passing none.
  const title = bidDayJobWords({ bids: input.bids, onBid: false, jobId: null, officeJobId: null })
  if (!title) return null
  const job = (input.jobLabel ?? '').trim()
  return { title, under: job ? `On ${job}` : JOB_MODE_BIDS_NO_JOB, pressLabel: `${title}. Open your bids today.` }
}

export const JOB_MODE_BIDS_TITLE = 'Your bids today'
export const JOB_MODE_BIDS_LEAD = 'The bids you worked on so far today. Keep the list now, or keep it at clock out.'
export const JOB_MODE_BIDS_OFFICE_WORDS = 'The office reads the list you keep beside your hours.'
export const JOB_MODE_BIDS_CLOSE_LABEL = 'Close'
export const JOB_MODE_BIDS_KEEPING_LABEL = 'Keeping…'
export const JOB_MODE_BIDS_READING = 'Reading your day…'
export const JOB_MODE_BIDS_NOT_READ = 'Your day could not be read. Close this and open it again.'
export const JOB_MODE_BIDS_NOT_KEPT_LEAD = 'Your list was not kept'

/** The press says what it keeps: 'Keep my list · 2 bids'. */
export function jobModeBidsKeepLabel(kept: number): string {
  return bidDayPressLabel('Keep my list', kept)
}

export function jobModeBidsKeptToast(kept: number): string {
  // The words of the My Time card's keep, so a list kept with every bid taken off says *no bid is on it* here too (finding 1027).
  return bidDayKeptWords(kept)
}
