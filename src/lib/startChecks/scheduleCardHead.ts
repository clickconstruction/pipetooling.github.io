/**
 * The head of a stage's card on the Schedule look (punch list #382, finding 475 of the walk of 2026-11-20). A card is
 * headed by the part of the site and the stage: *Lodge · Top Out*. Two jobs on one part each have a Top Out, and their
 * two cards read alike. So a card also names its job, and only then: a site with one job a part keeps the short head.
 *
 * It reads the cards that are drawn, so a finished stage, which has no card, never makes another card name its job.
 * Pure. No edge function copies this file.
 */
import type { Stage } from './startChecks'

type Headed = Pick<Stage, 'id' | 'part' | 'name' | 'job'>

const headKey = (s: Pick<Stage, 'part' | 'name'>): string => `${s.part.trim().toLowerCase()}\n${s.name.trim().toLowerCase()}`

/** The cards another card would be read for: the ids of the stages that share their part and their name with another. */
export function stagesThatReadAlike(stages: ReadonlyArray<Headed>): ReadonlySet<string> {
  const byHead = new Map<string, string[]>()
  for (const s of stages) byHead.set(headKey(s), [...(byHead.get(headKey(s)) ?? []), s.id])
  return new Set([...byHead.values()].filter((ids) => ids.length > 1).flat())
}

/** The card's head: the part, the stage, and the job where another card shares both. A job with no label adds nothing. */
export function scheduleCardHead(stage: Headed, alike: boolean): string {
  return [stage.part.trim(), stage.name.trim(), alike ? stage.job.trim() : ''].filter(Boolean).join(' · ')
}
