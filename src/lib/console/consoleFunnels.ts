/**
 * The Console, its three funnel bands (punch list #463, step 3): Prospects, Hires and Subs read through the
 * counts Prospects → Overview holds, so the two pages can never show two numbers for one step. From those
 * counts and the reader's doors: each step's people's side, the ratio under a step's name, and the words for a
 * step behind a door the reader does not hold. No React, no Supabase.
 *
 * The Overview counts what has come through a step: permits on file, companies ranked. The Console counts what
 * waits at it: permits to skim, companies not yet ranked. Both are worked out from the same read. The ratio is
 * the Overview's own (`throughRatio` over the Overview's own step counts), since it is that funnel's measure of
 * where it narrows.
 */
import { buildOverview, throughRatio, type FunnelKey, type OverviewCounts, type OverviewDoors, type OverviewPart, type StepKey } from '../prospects/funnelOverview'
import { val } from '../valuesInPlace'
import type { ConsoleBandKey, ConsoleReader } from './consoleChain'
import { sideKey, type SideRead } from './consoleLoad'

/** The readers this file answers. The page counts these as wired. */
export const FUNNEL_READERS: readonly ConsoleReader[] = ['permits_waiting', 'permits_investigating', 'deck_to_call', 'hiring_screen', 'hiring_contact', 'subs_to_rank', 'subs_never_called']

/** The Console's band for each of the Overview's funnels. */
export const FUNNEL_BANDS: Record<FunnelKey, ConsoleBandKey> = { jobs: 'prospects', hires: 'hires', subs: 'subs' }

/** A whole funnel behind doors the reader does not hold: the Overview draws no card for it, so these are the Console's words. */
export const FUNNEL_CLOSED_WORDS: Record<FunnelKey, string> = {
  jobs: 'Prospects opens this step to the office and the estimators.',
  hires: 'The State roll and the Hiring board open with the Hiring switch.',
  subs: 'The calling deck opens this step.',
}
export const PART_FAILED_WORDS = 'This count could not be read.'

const STEPS: readonly StepKey[] = ['identify', 'decide', 'contact', 'ours']
const stepKey = (funnel: FunnelKey, step: StepKey): string => `${FUNNEL_BANDS[funnel]}.${step}`
const n = (count: number): string => val('n', count.toLocaleString('en-US'))
const atLeastZero = (count: number): number => Math.max(0, count)

/** "2 wait on us in Messages." Nothing when the threads were not read, or when nobody waits. */
function onMessagesWords(count: number | null): string | null {
  if (count == null || count <= 0) return null
  return `${n(count)} ${count === 1 ? 'waits' : 'wait'} on us in Messages.`
}
const sentences = (...parts: Array<string | null>): string | null => parts.filter((p): p is string => !!p).join(' ') || null

export type FunnelSides = {
  /** Each step's people's side, by `sideKey`. A step with no entry is still being read. */
  reads: Map<string, SideRead>
  /** The ratio under a step's name, by the step's key: `12:1`, or *none yet*. */
  ratios: Map<string, string>
  /** A step the reader cannot open, or whose read failed, by the step's key: the words drawn in place of a count and a press. */
  closed: Map<string, string>
}

/**
 * What the three funnel bands draw. `held` is each part of the read that has answered, and `failed` each part whose
 * read failed: a failed part's steps say so and the page's retry line reads it again.
 */
export function funnelSides(counts: OverviewCounts, doors: OverviewDoors, nowMs: number, failed: ReadonlySet<OverviewPart> = new Set()): FunnelSides {
  const reads = new Map<string, SideRead>()
  const ratios = new Map<string, string>()
  const closed = new Map<string, string>()
  const held: Record<OverviewPart, boolean> = { permits: counts.permits != null, deck: counts.deck != null && counts.subs != null, roll: counts.roll != null, hiring: counts.hiring != null }

  // The Overview's own page, for its doors, its closed words and the counts its ratios are cut from.
  const page = buildOverview(counts, doors, nowMs)
  const drawn = new Set<FunnelKey>()
  for (const funnel of page.buckets.flatMap((b) => b.funnels)) {
    drawn.add(funnel.key)
    funnel.steps.forEach((step, i) => {
      const key = stepKey(funnel.key, step.key)
      if (!step.open) closed.set(key, step.closedWords)
      else if (failed.has(step.part) && !held[step.part]) closed.set(key, PART_FAILED_WORDS)
      const next = funnel.steps[i + 1]
      if (!next || !step.open || !next.open || !held[step.part] || !held[next.part]) return
      const ratio = throughRatio(step.count, next.count)
      if (ratio) ratios.set(key, ratio.text)
    })
  }
  for (const funnel of ['jobs', 'hires', 'subs'] as const) {
    if (drawn.has(funnel)) continue
    for (const step of STEPS) closed.set(stepKey(funnel, step), FUNNEL_CLOSED_WORDS[funnel])
  }

  const put = (funnel: FunnelKey, step: StepKey, read: SideRead): void => {
    const key = stepKey(funnel, step)
    if (!closed.has(key)) reads.set(sideKey(key, 'people'), read)
  }
  const p = counts.permits
  if (p) {
    put('jobs', 'identify', { count: p.waiting, oldestYmd: p.waiting > 0 ? p.oldestWaitingYmd : null })
    put('jobs', 'decide', { count: p.investigating, more: p.pursuing > 0 ? `${n(p.pursuing)} marked Pursue.` : null })
  }
  const d = counts.deck
  if (d) put('jobs', 'contact', { count: d.toCall, more: sentences(d.answeredBefore > 0 ? `${n(d.answeredBefore)} answered before.` : null, onMessagesWords(d.onMessages)) })
  const h = counts.hiring
  if (h) {
    const talking = h.interview + h.tryout
    put('hires', 'decide', { count: h.screen })
    put('hires', 'contact', { count: talking, more: talking > 0 ? `${n(h.interview)} in Interview. ${n(h.tryout)} on a Try-out.` : null })
  }
  const b = counts.subs
  if (b) {
    put('subs', 'decide', { count: atLeastZero(b.listed - b.ranked) })
    put('subs', 'contact', { count: atLeastZero(b.listed - b.called), more: sentences(b.answered > 0 ? `${n(b.answered)} answered.` : null, onMessagesWords(b.onMessages)) })
  }
  return { reads, ratios, closed }
}
