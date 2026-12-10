/**
 * An arrived order lands in Unsorted (punch list #502, the owner's call 502-U1): what the database answered, and the
 * one line the arrival sheet says of it. The database decides everything (`delivery_land_order`, migration
 * `20261210223800`): it lands a load's parts only where its typed order number is the name of exactly one Materials
 * purchase order, once. Any other load lands nothing, and the office lands it from the bill as before, so the sheet
 * says nothing new for it. Pure.
 */

/** Why nothing landed, as the function names it. */
export type LandingWhy = 'no_number' | 'no_match' | 'many' | 'empty' | 'already' | 'no_place'

const WHYS: readonly LandingWhy[] = ['no_number', 'no_match', 'many', 'empty', 'already', 'no_place']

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
  if (landing.why === 'already' && landing.order) return `Order ${landing.order} landed in Unsorted with an earlier load.`
  return ''
}

/** What the sheet says when the landing itself failed. The arrival is kept either way. */
export const LANDING_FAILED = 'The arrival is kept. Its parts did not land in Unsorted.'

/** Whether a press is one the sheet asks the database to land: an order's load, all of it here. */
export function shouldLand(load: { source: 'wait' | 'order' }, answer: 'all' | 'short'): boolean {
  return load.source === 'order' && answer === 'all'
}
