import { loadsNeedingACall, type DeliveryLoad, type DeliveryRow } from '../materials/deliveriesByDay'
import { plainSentence } from '../valuesInPlace'

/**
 * Loads that need a call, for the office's Needs you card (punch list #502, decision 10).
 *
 * A load arriving pushes no phone. A load whose day passed, or one due today that holds work starting by the next
 * working day, is the office's to chase, and until now it was read only by opening Materials → Deliveries. This
 * counts those loads with the list's own rule (`loadsNeedingACall`), so the card and the tab can never disagree.
 * Pure; `loadsToCallIo.ts` reads.
 */
export interface LoadsToCall {
  /** The loads owed a call, in the list's order: what holds the next work first. */
  rows: ReadonlyArray<Pick<DeliveryRow, 'status' | 'holdsNextWork'> & { title: string }>
  /** How many of them hold work that starts by the next working day. */
  holding: number
}

export function loadsToCall(loads: ReadonlyArray<DeliveryLoad>, today: string): LoadsToCall {
  const rows = loadsNeedingACall(loads, today).map((r) => ({ title: r.load.title, status: r.status, holdsNextWork: r.holdsNextWork }))
  return { rows, holding: rows.filter((r) => r.holdsNextWork).length }
}

/** The line's title: *A load needs a call*, *3 loads need a call*. */
export function loadsToCallTitle(n: number): string {
  return n === 1 ? 'A load needs a call' : `${n} loads need a call`
}

/** Under the title: the first load and where it stands, how many more, and how many hold work about to start. */
export function loadsToCallDetail(d: LoadsToCall): string {
  const first = d.rows[0]
  if (!first) return ''
  const name = first.title.trim() || 'A load'
  const stands = plainSentence(first.status).trim()
  const lead = stands ? `${name}, ${stands}.` : `${name}.`
  const more = d.rows.length - 1
  const moreWords = more > 0 ? ` ${more} more.` : ''
  const held = d.holding === 0 ? '' : d.holding === 1 ? ' One holds work that starts by the next working day.' : ` ${d.holding} hold work that starts by the next working day.`
  return `${lead}${moreWords}${held} Open Deliveries to call who brings it.`
}

/** Red when a load holds work about to start: a crew is sent to a job with nothing to set. Amber otherwise. */
export function loadsToCallSeverity(d: LoadsToCall): 'red' | 'amber' {
  return d.holding > 0 ? 'red' : 'amber'
}

/** The press: it opens the list, whose first section is Needs a call. It calls nobody. */
export const LOADS_TO_CALL_ACTION = 'Open Deliveries'

export const LOADS_TO_CALL_HREF = '/materials?tab=deliveries'
