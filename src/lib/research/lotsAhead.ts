/**
 * The lots read ahead at the county (punch list #464, step 4, the first part that reads outside the
 * building). Each morning, before it writes its notes, `permit-research` asks the county for the lots
 * nobody has opened, so the note of that morning says *The lot* without a person's press.
 *
 * - **Which lots.** The lots of the permits a robot reads, *We want it* first and then *Acceptable*,
 *   in the order the run holds them. Two permits at one address are one lot, asked once.
 * - **Each lot once.** A lot with a kept answer is left alone: the county's record, or its word that
 *   it holds no parcel there. A person's press still asks either again by its own rule. A lot whose
 *   asking failed (the county's server did not answer) is asked again once it has rested.
 * - **A cap a run.** A run asks so many and no more, and says how many wait for the next one.
 *
 * This file decides and counts. It asks nobody: the asking is `_shared/permitParcelAsk.ts`, the one
 * way the card's press asks too. Pure: no React, no Supabase, no browser.
 */

/** One permit a robot reads, with the key its lot is kept under (`parcelLookupKey`). Null when it has no address to ask by. */
export type LotTarget = { permitId: string; key: string | null }

/** What `permit_lookups` keeps for a lot: found, or no parcel (`found` false, no error), or a failure with its reason. */
export type KeptLot = { found: boolean; error: string | null; lookedUpAt: string }

export type LotsRule = {
  /** The most lots one run asks. */
  cap: number
  /** How long a failed asking rests before the robot asks again. */
  failureRestMs: number
}

/** The most lots one run asks. */
export const LOTS_A_RUN = 60
/** A run stops asking once this much time is spent, whatever the cap. */
export const LOTS_BUDGET_MS = 45_000
/** A failed asking rests an hour, as it does for the press (`FAILURE_FRESH_DAYS`). */
export const LOT_FAILURE_REST_MS = 60 * 60 * 1000

export const LOTS_RULE: LotsRule = { cap: LOTS_A_RUN, failureRestMs: LOT_FAILURE_REST_MS }

/** True when the robot should ask the county for this lot: nothing is kept, or only a failure that has rested. */
export function lotWaits(kept: KeptLot | null | undefined, nowMs: number, failureRestMs: number = LOT_FAILURE_REST_MS): boolean {
  if (!kept) return true
  if (kept.found || !kept.error) return false
  const at = Date.parse(kept.lookedUpAt)
  return !Number.isFinite(at) || nowMs - at >= failureRestMs
}

/** The lots a run asks, in order, and how many more wait past its cap. */
export type LotsPlan = { ask: LotTarget[]; waiting: number }

/**
 * The run's list. `targets` is every permit a robot reads, first band first. Each lot appears once,
 * under the first permit that names it, since that permit's own id for the lot is what the county
 * is asked by.
 */
export function lotsToAsk(targets: readonly LotTarget[], kept: ReadonlyMap<string, KeptLot>, nowMs: number, rule: LotsRule = LOTS_RULE): LotsPlan {
  const seen = new Set<string>()
  const waits: LotTarget[] = []
  for (const t of targets) {
    if (t.key == null || t.key === '' || seen.has(t.key)) continue
    seen.add(t.key)
    if (lotWaits(kept.get(t.key), nowMs, rule.failureRestMs)) waits.push(t)
  }
  const cap = Math.max(0, Math.floor(rule.cap))
  return { ask: waits.slice(0, cap), waiting: Math.max(0, waits.length - cap) }
}

/** What a run did at the county: how many lots it asked, how many the county held, and how many wait for the next run. */
export type LotsTally = { asked: number; found: number; waiting: number }

/**
 * The run's three counts. `answers` holds one entry for each lot the run got to, in the plan's
 * order: a run that ran out of time leaves the rest of its list waiting, and a lot whose asking
 * failed waits too, since the next run asks it again.
 */
export function lotsTally(plan: LotsPlan, answers: ReadonlyArray<{ found: boolean; error: string | null }>): LotsTally {
  const asked = Math.min(answers.length, plan.ask.length)
  const got = answers.slice(0, asked)
  const found = got.filter((a) => a.found).length
  const failed = got.filter((a) => !a.found && a.error != null && a.error !== '').length
  return { asked, found, waiting: plan.waiting + (plan.ask.length - asked) + failed }
}
