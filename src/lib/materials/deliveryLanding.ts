/**
 * An arrived order lands in Unsorted (punch list #502, the owner's call 502-U1): what the database answered, and the
 * one line the arrival sheet says of it. A single explicit purchase order wins. Only without a pick does an exact, unique
 * typed name match. The posting and its receipt are one transaction per job and order. A missing answer does not tell
 * us whether that transaction committed. Retry only with the original arrival id.
 */

/** Why nothing landed, as the function names it. */
export type LandingWhy = 'no_number' | 'no_match' | 'many' | 'empty' | 'already' | 'no_place' | 'changed' | 'unconfirmed'

const WHYS: readonly LandingWhy[] = ['no_number', 'no_match', 'many', 'empty', 'already', 'no_place', 'changed', 'unconfirmed']

export interface Landing {
  /** How many lines landed on the job's ledger. 0 when nothing did. */
  landed: number
  /** The purchase order's name, when one was found. */
  order: string | null
  /** Why nothing landed. Null when something did. */
  why: LandingWhy | null
}

/** The function's answer as a `Landing`. Null for an answer that is not one. */
export function landingOf(answer: unknown): Landing | null {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return null
  const a = answer as Record<string, unknown>
  const landed = typeof a.landed === 'number' && Number.isFinite(a.landed) && a.landed > 0 ? Math.floor(a.landed) : 0
  const order = typeof a.order === 'string' && a.order.trim() !== '' ? a.order.trim() : null
  const why = WHYS.includes(a.why as LandingWhy) ? (a.why as LandingWhy) : null
  if (landed === 0 && why === null) return null
  return { landed, order, why: landed > 0 ? null : why }
}

/**
 * The line under the kept words. Empty when nothing landed and there is nothing for the person on site to do about
 * it: the office lands that load from the bill, as it did before.
 */
export function landedWords(landing: Landing | null | undefined): string {
  if (!landing) return ''
  if (landing.landed > 0) {
    const lines = `${landing.landed} ${landing.landed === 1 ? 'line' : 'lines'}`
    const from = landing.order ? ` from order ${landing.order}` : ''
    return `${lines}${from} landed in Unsorted. Put the parts away from there.`
  }
  if (landing.why === 'unconfirmed') return 'No open inventory update for this delivery. Check the job with the office.'
  if (landing.why === 'changed') return 'The order changed. No parts were added. Ask the office to check the bill.'
  if (landing.why === 'already') {
    const order = landing.order ? `Order ${landing.order}` : 'This order'
    return `${order} landed in Unsorted with an earlier load.`
  }
  return ''
}

/** What the sheet says when the landing itself failed. The arrival is kept either way. */
export const LANDING_FAILED = 'Arrival saved. We could not confirm the inventory update.'

/** Whether a press is one the sheet asks the database to land: an order's load, all of it here. */
export function shouldLand(load: { source: 'wait' | 'order' }, answer: 'all' | 'short'): boolean {
  return load.source === 'order' && answer === 'all'
}
