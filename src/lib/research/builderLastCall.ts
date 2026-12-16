/**
 * Permits, a company's profile: the line of Us and them that says whether we ever called them (punch list
 * #465, step 3's leftover, drawn on step 2's page as *Never called*). No React, no Supabase.
 *
 * A call is a line the calling deck logged on a lead, *Answered* or *Didn't answer* (`CALL_INTERACTION_TYPES`).
 * The page's own call saves one too (`builderCallIo.ts`). The leads read are every lead on Prospects whose
 * company is this name, on either deck and whatever became of it: a company we called and then set aside
 * was still called.
 *
 * Three things the line keeps to:
 *   - It says *Never called* only when the reader may read the leads. A reader who may not gets no line,
 *     since an empty answer from the database would read the same as no call.
 *   - A lead with no call on it is said, so nobody makes a second lead for the company.
 *   - A call logged on a lead under another spelling is not found. The match is the one the page's own
 *     call uses to find its lead.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import { reachDay } from './permitReach'

/** The newest call on the company's leads. */
export type BuilderLastCall = { interaction_type: string; created_at: string | null; created_by: string | null }

/** What the leads of one name hold: how many leads, how many calls on them, and the newest call. */
export type BuilderCalls = { leads: number; calls: number; last: BuilderLastCall | null }

/** "they answered" or "no answer". */
export function callOutcomeWords(interactionType: string): string {
  return interactionType === 'answered' ? 'they answered' : 'no answer'
}

/**
 * "Never called." · "Never called. A lead is on Prospects with no call on it." ·
 * "Last called Dec 4 by Dana Whitlock: they answered. 3 calls logged."
 * `byName` is the caller as the page knows them, or null.
 */
export function lastCallLine(calls: BuilderCalls, todayYmd: string, byName: string | null = null): string {
  const last = calls.last
  if (calls.calls <= 0 || !last) {
    if (calls.leads <= 0) return 'Never called.'
    return calls.leads === 1 ? 'Never called. A lead is on Prospects with no call on it.' : `Never called. ${val('leads', String(calls.leads))} leads are on Prospects with no call on them.`
  }
  const day = last.created_at ? reachDay(calendarYmdInAppTzFromIso(last.created_at), todayYmd) : null
  const who = (byName ?? '').trim()
  const lead = `Last called${day ? ` ${val('last', day)}` : ''}${who ? ` by ${val('by', who)}` : ''}: ${callOutcomeWords(last.interaction_type)}.`
  return calls.calls > 1 ? `${lead} ${val('calls', String(calls.calls))} calls logged.` : lead
}
