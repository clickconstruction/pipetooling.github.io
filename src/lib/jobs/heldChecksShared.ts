/**
 * One read of the held checks for every door that shows them (punch list #437, piece 3).
 *
 * The Dashboard says a held check in two places, a line of Needs you and the Checks card inside Money in. Both
 * ask here, so the bank's rows are read once and the two doors can never disagree. A press in either door calls
 * `heldChecksChanged`, and every door reads again.
 *
 * A read is shared for a short while only, so a page opened later reads afresh. A reader handed in by a test is
 * never shared.
 */
import { readHeldCheckFacts } from './heldCheckIo'
import type { HeldCheckFacts } from './heldCheck'

export type HeldCheckReader = (todayYmd: string) => Promise<HeldCheckFacts>

/** How long one read answers every door that asks. */
export const HELD_CHECKS_SHARED_MS = 15_000

let last: { todayYmd: string; at: number; promise: Promise<HeldCheckFacts> } | null = null
const listeners = new Set<() => void>()

export function readHeldCheckFactsShared(todayYmd: string, read: HeldCheckReader = readHeldCheckFacts, nowMs: number = Date.now()): Promise<HeldCheckFacts> {
  if (read !== readHeldCheckFacts) return read(todayYmd)
  if (last && last.todayYmd === todayYmd && nowMs - last.at < HELD_CHECKS_SHARED_MS) return last.promise
  const promise = read(todayYmd)
  const mine = { todayYmd, at: nowMs, promise }
  last = mine
  // A read that failed answers nobody else: the next door asks again.
  promise.catch(() => {
    if (last === mine) last = null
  })
  return promise
}

/** A hold was made, ended or paired: forget the shared read and tell every door to read again. */
export function heldChecksChanged(): void {
  last = null
  for (const tell of [...listeners]) tell()
}

export function onHeldChecksChanged(tell: () => void): () => void {
  listeners.add(tell)
  return () => {
    listeners.delete(tell)
  }
}
