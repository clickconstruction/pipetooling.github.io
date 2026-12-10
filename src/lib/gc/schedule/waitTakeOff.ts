import type { ScheduleWait } from './types'

/**
 * Taking a wait off the schedule asks first (finding 1097, punch list #502).
 *
 * **Take it off** was one press with no window and no way back. Since the arrival sheet a delivery wait can carry
 * what a person on site said of it: the hour, where they stood, who took it in, what was missing and the ticket's
 * photo. Those rows go with the wait (`delivery_arrivals.wait_id`, deleted with it). So the press reads whether the
 * wait has one and says so before anything goes. Pure: the window's words. `waitTakeOffIo.ts` reads.
 */
export interface WaitArrivalSaid {
  answer: 'all' | 'short'
  /** Who pressed it. Empty: nobody was named. */
  by: string
}

/** What the press knows of the wait's arrivals: how many, and the newest. Null: it could not be read. */
export type WaitArrivals = { count: number; newest: WaitArrivalSaid | null } | null

export const WAIT_TAKE_OFF_LABEL = 'Take it off'

export interface WaitTakeOffAsk {
  title: string
  message: string
  confirmLabel: string
}

function arrivalWords(arrivals: WaitArrivals, isDelivery: boolean): string {
  if (!isDelivery) return ''
  if (arrivals === null) return ' If someone on site said this load came, what they said goes with it.'
  if (arrivals.count <= 0 || !arrivals.newest) return ''
  const who = arrivals.newest.by.trim() || 'Someone on site'
  const said = arrivals.newest.answer === 'all' ? 'said all of it is here' : 'said some of it is missing'
  const more = arrivals.count > 1 ? ` ${arrivals.count} answers are kept in all.` : ''
  return ` ${who} ${said}.${more} That goes with it: the hour, the place and the ticket’s photo.`
}

/** The window's words: what comes off, what stops waiting on it, and what of its arrival goes too. */
export function waitTakeOffAsk(wait: Pick<ScheduleWait, 'kind' | 'title' | 'lineIds'>, arrivals: WaitArrivals): WaitTakeOffAsk {
  const name = wait.title.trim()
  const n = wait.lineIds.length
  const held = n === 0 ? 'It holds no work.' : n === 1 ? 'The one line it holds stops waiting on it.' : `The ${n} lines it holds stop waiting on it.`
  return {
    title: name ? `Take “${name}” off the schedule?` : 'Take this off the schedule?',
    message: `${held}${arrivalWords(arrivals, wait.kind === 'delivery')} It cannot be put back.`,
    confirmLabel: WAIT_TAKE_OFF_LABEL,
  }
}
