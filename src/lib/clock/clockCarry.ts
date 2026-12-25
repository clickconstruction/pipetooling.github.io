/**
 * The clock carries past midnight (migration `*_clock_carries_past_midnight`).
 *
 * Every night at 11:59 PM the database closes every open clock session on the last instant of its day
 * (`auto_clock_out_open_sessions_eod`). A session never crosses midnight: hours are counted on the session's work
 * date, and the Hours grid, the Team board and Who's where draw a session inside its own day. For a person the
 * office says works across midnight (`users.clock_carries_past_midnight`), the database then opens a new session
 * at 12:00 AM on the new day, on the same job or bid with the same plan (`carry_clock_sessions_past_midnight`),
 * and marks it with the session it follows (`clock_sessions.carried_from_session_id`).
 *
 * This file is the rule's words and its reads of a row. Pure. The switch's read and write are `clockCarryIo.ts`,
 * who may press it is `canSetClockCarry` in `lib/people/personDeskGates.ts`, and the database holds the same rule
 * in `users_guard_privileged_columns`.
 */

/** The desk row's name and the switch's own words. */
export const CLOCK_CARRY_ROW_LABEL = 'Past midnight'
export const CLOCK_CARRY_SWITCH_LABEL = 'Clock carries past midnight'

/** Under the switch: what the night does with this person's clock, either way. */
export const CLOCK_CARRY_ON_HINT =
  'At 11:59 PM their session ends, and a new one starts at 12:00 AM on the same job. A session opened that way ends at the next 11:59 PM like anyone’s.'
export const CLOCK_CARRY_OFF_HINT = 'At 11:59 PM the clock stops, as it does for everyone. Turn this on for someone who works across midnight.'

/** The toast after the press. */
export function clockCarrySavedWords(on: boolean): string {
  return on ? 'Their clock now carries past midnight.' : 'Their clock stops at 11:59 PM again.'
}

/** Why the switch is shown and cannot be pressed. */
export function clockCarryLockTitle(isSelf: boolean): string {
  return isSelf ? 'Nobody changes this on their own account. Ask someone else in the office.' : 'The office changes this. The value is shown so you know where it stands.'
}

/** One carried night as the database holds it: the session the app opened at 12:00 AM and the session it follows. */
export type ClockCarryPair = { id: string; carried_from_session_id: string }

/** The two halves of every carried night in a read, by session id. */
export type ClockCarryMarks = {
  /** Sessions the app opened at 12:00 AM. */
  carried: ReadonlySet<string>
  /** Sessions that ended at 11:59 PM and were carried on. Their 11:59 PM end is right, so they wear no forgotten clock-out warning. */
  carriedOn: ReadonlySet<string>
}

export const NO_CLOCK_CARRY_MARKS: ClockCarryMarks = { carried: new Set(), carriedOn: new Set() }

export function clockCarryMarksOf(pairs: ReadonlyArray<ClockCarryPair>): ClockCarryMarks {
  const carried = new Set<string>()
  const carriedOn = new Set<string>()
  for (const p of pairs) {
    if (!p.id || !p.carried_from_session_id) continue
    carried.add(p.id)
    carriedOn.add(p.carried_from_session_id)
  }
  return { carried, carriedOn }
}

/** The approver's chip on the half that starts at 12:00 AM. */
export const CARRIED_CHIP = 'started by the app at midnight'
export const CARRIED_CHIP_TITLE =
  'They were on the clock at 11:59 PM and their clock carries past midnight, so the app opened this session at 12:00 AM. Check the end time before approving.'

/** The approver's chip on the half that ends at 11:59 PM, in place of the forgotten clock-out warning. */
export const CARRIED_ON_CHIP = 'carried on past midnight'
export const CARRIED_ON_CHIP_TITLE = 'They kept working. The rest of the night is a second session that starts at 12:00 AM the next day.'

/**
 * When the clock button reads its sessions again after the company day turns, in milliseconds from the turn.
 * The close runs in the minute before midnight and the carry in the five minutes after it, on the scheduler's
 * own minute, so one read at the turn can land between the two: the button reads at once (the close has run),
 * again once the first carry has had its minute, and a last time after the carry's window has shut.
 */
export const CLOCK_READS_AFTER_DAY_TURN_MS: readonly number[] = [0, 75_000, 330_000]

/**
 * Whether the company day turned between two looks at the calendar. Blank on either side is no turn: the first
 * look of a page has nothing to compare with.
 */
export function companyDayTurned(beforeYmd: string | null | undefined, nowYmd: string | null | undefined): boolean {
  if (!beforeYmd || !nowYmd) return false
  return beforeYmd !== nowYmd
}
