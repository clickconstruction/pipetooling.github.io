/**
 * The Job Mode press bar (punch list #189, PR 2, v2.5905).
 *
 * On a phone the day's press leaves the scrolling card for a bar pinned above the tab bar: a row
 * of 44 px buttons (Turnaway, % done, Break since punch list #473, Clock out) over Leave report and the day's press at
 * 56 px. This kernel is the one place the bar's rows are decided — which buttons show, their
 * words, which are disabled — from the card's state, the role, the open session, hourly or
 * salaried, and whether there is a current job. `JobModePressBar` only draws what it returns, and
 * `DashboardJobModeCard` reads the day's press from `pickJobModeDayPress` for the desktop grid
 * and the bar alike, so the two cannot drift.
 *
 * The words are imported, never retyped: the On my way / I'm here labels are `ON_MY_WAY_WORDS`',
 * the rest of the card's labels live in `JOB_MODE_PRESS_WORDS` below and the card reads them
 * from here.
 */
import type { UserRole } from '../../types/userRole'
import { BACK_TO_WORK_LABEL, BREAK_LABEL, breakOffered } from '../clock/clockBreak'
import { CLOCK_IN_ACCENT_TEXT, CLOCK_IN_ACCENT_UNDER_WORDS } from '../clock/clockColors'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../deadPress'
import type { JobModeState } from '../jobModePickCurrentNext'
import { isSubcontractorLikeRole } from '../subcontractorLikeRole'
import { ON_MY_WAY_WORDS, type Leg } from './onMyWay'

/** The card's big-button words (two lines where the desktop grid draws them so). One source. */
export const JOB_MODE_PRESS_WORDS = {
  clockIn: 'Clock In',
  onMyWay: ON_MY_WAY_WORDS.button,
  imHere: ON_MY_WAY_WORDS.hereButton,
  wrapUp: 'Wrap Up\nDay',
  lastJob: 'Last job\nof the day',
  chooseNext: 'Choose Next\nJob',
  leaveReport: 'Leave\nReport',
  turnaway: 'Turnaway — not ready / not home',
  clockOut: 'Clock out',
} as const

/** The bar's own short words, the mock-up's (to-dos/phone-first, approved 2026-10-26). */
export const PRESS_BAR_WORDS = {
  turnaway: 'Turnaway',
  pctDone: '% done',
  clockOut: JOB_MODE_PRESS_WORDS.clockOut,
  leaveReport: 'Leave report',
  /** The clock bar's own words (punch list #473, step 3), never retyped. */
  break: BREAK_LABEL,
  backToWork: BACK_TO_WORK_LABEL,
} as const

/** The CSS variable the bar sets while mounted; Layout adds it to the page's bottom padding. */
export const JOB_MODE_PRESS_BAR_VAR = '--job-mode-press-bar'

export type DayPressKind = 'manual-clock-in' | 'next' | 'im-here' | 'wrap-up' | 'last-job' | 'open-update-focus'
export type DayPressTone = 'orange' | 'green' | 'blue' | 'red' | 'grey'

/**
 * The day's press colours by tone, the card's own: Clock In in the clock-in orange's deep shade (v2.3193, deep since v2.6186), On my
 * way green, I'm here blue (v2.5573), Wrap Up Day red, a dead press the theme's grey (`DEAD_PRESS_FILL`, v2.6062). Action colours stay literal
 * (CLAUDE.md → Theme tokens); the desktop grid and the press bar both read them here.
 */
export const DAY_PRESS_COLORS: Record<DayPressTone, string> = {
  orange: CLOCK_IN_ACCENT_UNDER_WORDS,
  green: '#15803d',
  blue: '#1d4ed8',
  red: '#dc2626',
  grey: DEAD_PRESS_FILL,
}

/** The words on each press colour: white, on the clock-in orange too since its fill deepened (v2.6186; v2.5981 had them dark), and the theme's dark grey on a dead press, where white read 2.54:1 (v2.6062). */
export const DAY_PRESS_TEXT: Record<DayPressTone, string> = {
  orange: CLOCK_IN_ACCENT_TEXT,
  green: 'white',
  blue: 'white',
  red: 'white',
  grey: DEAD_PRESS_TEXT,
}

/** Leave report's blue, the card's. */
export const LEAVE_REPORT_BLUE = '#2563eb'

/** The day's press: the card's six states, one button. */
export type JobModeDayPress = {
  kind: DayPressKind
  /** Which advance a `next` press means — the first job of the day, or the next one. Null otherwise. */
  intent: 'start-first' | 'next-job' | null
  label: string
  tone: DayPressTone
  disabled: boolean
}

/**
 * The day's press from the card's state (`pickCurrentAndNextScheduleBlock`), the open session's leg
 * (`legOf`), whether a next block exists and whether the person clocks out by hand. The six states:
 * Clock In (no clock, no schedule, orange), On my way (green), I'm here (on the way, blue),
 * Wrap Up Day (last job, hourly, red), Last job of the day (last job, salaried, grey and dead),
 * Choose Next Job (nothing next, green).
 */
export function pickJobModeDayPress(input: {
  leg: Leg
  state: JobModeState
  hasNextBlock: boolean
  canClockOut: boolean
}): JobModeDayPress {
  const { leg, state, hasNextBlock, canClockOut } = input
  // On the way (v2.5573): the one press is the arrival.
  if (leg === 'on-the-way') {
    return { kind: 'im-here', intent: null, label: JOB_MODE_PRESS_WORDS.imHere, tone: 'blue', disabled: false }
  }
  if (state === 'no-clock-no-schedule') {
    return { kind: 'manual-clock-in', intent: null, label: JOB_MODE_PRESS_WORDS.clockIn, tone: 'orange', disabled: false }
  }
  if (state === 'not-clocked-in-with-schedule' && hasNextBlock) {
    return { kind: 'next', intent: 'start-first', label: JOB_MODE_PRESS_WORDS.onMyWay, tone: 'green', disabled: false }
  }
  if (state === 'on-scheduled-job-not-last' && hasNextBlock) {
    return { kind: 'next', intent: 'next-job', label: JOB_MODE_PRESS_WORDS.onMyWay, tone: 'green', disabled: false }
  }
  if (state === 'on-scheduled-job-last') {
    // Every other job today is visited — offer the day's ending instead of a dead button
    // (v2.2558). Salaried users keep the informational label.
    if (canClockOut) return { kind: 'wrap-up', intent: null, label: JOB_MODE_PRESS_WORDS.wrapUp, tone: 'red', disabled: false }
    return { kind: 'last-job', intent: null, label: JOB_MODE_PRESS_WORDS.lastJob, tone: 'grey', disabled: true }
  }
  if ((state === 'on-off-schedule-job' || state === 'on-bid') && hasNextBlock) {
    return { kind: 'next', intent: 'next-job', label: JOB_MODE_PRESS_WORDS.onMyWay, tone: 'green', disabled: false }
  }
  // No next block — the regular Update Focus modal, where a job can be searched for.
  return { kind: 'open-update-focus', intent: null, label: JOB_MODE_PRESS_WORDS.chooseNext, tone: 'green', disabled: false }
}

/** My Schedule's Update % done gate (v2.1806, superintendents since v2.2635): subs, helpers, superintendents. */
export function pctDoneOffered(role: UserRole | null | undefined): boolean {
  return isSubcontractorLikeRole(role) || role === 'superintendent'
}

/** The quiet Clock out's rule: an open session, clocked out by hand, and Wrap Up Day not already the day's press. */
export function clockOutOffered(input: { sessionOpen: boolean; canClockOut: boolean; dayPressKind: DayPressKind }): boolean {
  return input.sessionOpen && input.canClockOut && input.dayPressKind !== 'wrap-up'
}

/**
 * Break's rule on Job Mode (punch list #473, step 3): the clock bar's own rule, an open session clocked out by hand
 * (`breakOffered`), once the clock bar is there to take the press. It is not offered on the way to a job: the day's
 * press there is I'm here, and a break would end the drive's session before it has an arrival. Unlike the quiet
 * Clock out it stays while Wrap Up Day is the day's press, since a lunch on the last job is still a lunch.
 */
export function jobModeBreakOffered(input: { doorOpen: boolean; sessionOpen: boolean; canClockOut: boolean; leg: Leg }): boolean {
  return input.doorOpen && input.leg !== 'on-the-way' && breakOffered({ sessionOpen: input.sessionOpen, salaried: !input.canClockOut })
}

/**
 * Turnaway's rule (the owner's word, 2026-11-22): a person turns away from a job only once they are on the clock,
 * on the way to it or on site. Until then the press is not drawn. On the clock with no current job it is not drawn
 * either, where it was drawn dead. The press bar and the desk's grid both read this.
 */
export function turnawayOffered(input: { sessionOpen: boolean; hasCurrentJob: boolean }): boolean {
  return input.sessionOpen && input.hasCurrentJob
}

export type PressBarButtonId = 'turnaway' | 'pct-done' | 'break' | 'back-to-work' | 'clock-out' | 'leave-report' | 'day-press'

export type PressBarButton = {
  id: PressBarButtonId
  label: string
  disabled: boolean
}

/** The bar's two rows: the small row over the big one. A hidden slot leaves the row to the rest. */
export type PressBarRows = {
  top: PressBarButton[]
  bottom: PressBarButton[]
}

/** A two-line card label on one line in the bar ("On my\nway" → "On my way"). */
export function oneLine(label: string): string {
  return label.replace(/\n/g, ' ')
}

/**
 * The bar's rows. Turnaway shows once the person is on the clock with a current job (`turnawayOffered`);
 * Leave report always shows and is dead without a current job (the card's `leaveReportTarget`); %
 * done shows only for the roles that move a job's percent and only
 * with a job clocked in; Break shows under `jobModeBreakOffered`, which the card answers, and sits
 * before Clock out; Clock out shows under the quiet link's rule; the day's press is always
 * the last button, one line. On a break no session is open, so the small row is Back to work alone.
 */
export function buildJobModePressBar(input: {
  dayPress: JobModeDayPress
  role: UserRole | null | undefined
  sessionOpen: boolean
  canClockOut: boolean
  hasCurrentJob: boolean
  /** Break is offered (`jobModeBreakOffered`). Left out, the bar has no Break. */
  breakOffered?: boolean
  /** A break is in hand on this device, so the small row offers Back to work. */
  onBreak?: boolean
  /** One of the break's two presses is being sent, so neither takes a second press. */
  breakSending?: boolean
}): PressBarRows {
  const { dayPress, role, sessionOpen, canClockOut, hasCurrentJob } = input
  const top: PressBarButton[] = turnawayOffered({ sessionOpen, hasCurrentJob }) ? [{ id: 'turnaway', label: PRESS_BAR_WORDS.turnaway, disabled: false }] : []
  if (pctDoneOffered(role) && hasCurrentJob) top.push({ id: 'pct-done', label: PRESS_BAR_WORDS.pctDone, disabled: false })
  if (input.breakOffered && sessionOpen) top.push({ id: 'break', label: PRESS_BAR_WORDS.break, disabled: input.breakSending === true })
  if (input.onBreak && !sessionOpen) top.push({ id: 'back-to-work', label: PRESS_BAR_WORDS.backToWork, disabled: input.breakSending === true })
  if (clockOutOffered({ sessionOpen, canClockOut, dayPressKind: dayPress.kind })) {
    top.push({ id: 'clock-out', label: PRESS_BAR_WORDS.clockOut, disabled: false })
  }
  const bottom: PressBarButton[] = [
    { id: 'leave-report', label: PRESS_BAR_WORDS.leaveReport, disabled: !hasCurrentJob },
    { id: 'day-press', label: oneLine(dayPress.label), disabled: dayPress.disabled },
  ]
  return { top, bottom }
}
