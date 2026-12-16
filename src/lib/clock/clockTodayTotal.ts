/**
 * The running time on the clock bar: today's sessions added up, an open one counted to now.
 *
 * A session the office rejected or took back is not time worked, so it is left out (finding 1025). The Dashboard's
 * *Currently In* strip leaves the same two out of its *Today*, and the bar read 2:48 over it for a person with one
 * rejected session that day.
 */
export type ClockTotalSession = {
  clocked_in_at: string
  clocked_out_at: string | null
  rejected_at?: string | null
  revoked_at?: string | null
}

export function clockTodayTotalSeconds(sessions: ReadonlyArray<ClockTotalSession>, nowMs: number): number {
  return sessions.reduce((sum, s) => {
    if (s.rejected_at || s.revoked_at) return sum
    const inMs = new Date(s.clocked_in_at).getTime()
    const outMs = s.clocked_out_at ? new Date(s.clocked_out_at).getTime() : nowMs
    return sum + Math.floor((outMs - inMs) / 1000)
  }, 0)
}
