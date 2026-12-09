/**
 * The quiet hours of a change's push (punch list #494). The owner's answer of 2026-12-08: nothing between 8 pm and
 * 6 am. Every push already goes through each person's **Push me** hours (punch list #141), where a person who set none
 * is pushed at any hour. A change on a job keeps that one rule and fills its gap: a person with no hours of their own
 * is read as pushed 6 AM to 8 PM every day, the hours the **Push me** block itself starts a person from.
 *
 * A change held this way is not pushed later, as #141 decided for every push. It is kept as a held row, so the
 * Dashboard's **While you were off** line names it (`whatWaitedIo.ts` reads a person with no hours through these same
 * hours), and the job's thread holds it until **I saw it** once the receipt is built. Pure.
 */
import type { OfficeHours } from '../messages/hasRule'
import { PUSH_HOURS_DEFAULT, type PushHoursByUser } from '../messages/pushHours'

/** 6 AM to 8 PM, every day: what a person with no Push me hours is read as, for a change on a job. */
export const JOB_CHANGE_QUIET_HOURS = PUSH_HOURS_DEFAULT

/**
 * Everyone's hours as a change's push reads them: a person's own hours where they set some, and the quiet hours for
 * each of the people named who set none, or whose row does not read. The map handed in is not changed.
 */
export function withQuietHours(hours: PushHoursByUser, userIds: readonly string[]): PushHoursByUser {
  const out = new Map<string, OfficeHours | null>(hours)
  for (const userId of userIds) if (userId && (out.get(userId) ?? null) === null) out.set(userId, JOB_CHANGE_QUIET_HOURS)
  return out
}
