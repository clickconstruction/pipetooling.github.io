/**
 * Two things the screens say about a stage, kept beside `startChecks.ts` and out of it (findings 590 and 591 of the
 * walk of 2026-11-30). `startChecks.ts` has a copy for the edge functions, so a change there owes a deploy. Pure. No
 * edge function copies this file.
 *
 *   - A message names a stage by its part of the site and its name: *Lodge top out*. Two jobs on one part each have
 *     a Top Out, so the ask could not say which it meant. Where another card shares the part and the stage, the
 *     message names the job too, by the rule the Schedule look's cards follow (`scheduleCardHead.ts`).
 *   - Go's words said *Send the crew for Fri Nov 20* on a stage whose first day had passed, nine days after it.
 */
import { goWords, weekDay, type Stage } from './startChecks'

/**
 * The stage as a message should name it. `alike` holds the stages another card would be read for
 * (`stagesThatReadAlike`). One of those carries its job in its part, so `askText` and `holdText` write *Lodge J2101
 * top out*, and *J2101 top out* on a site that is one part. Every other stage comes back as it was. A job with no
 * label adds nothing.
 */
export function stageForMessage(stage: Stage, alike: ReadonlySet<string> | undefined): Stage {
  const job = stage.job.trim()
  if (!alike?.has(stage.id) || !job) return stage
  return { ...stage, part: [stage.part.trim(), job].filter(Boolean).join(' ') }
}

/** Whether our first day for the stage is behind us. A stage with no days planned has none to pass. */
export const firstDayPassed = (stage: Pick<Stage, 'window'>, today: string): boolean => !!stage.window && stage.window[0] < today

/**
 * What Go does, under its name, on the day it is read. With our first day ahead or today it is `goWords`. With that
 * day passed it says so, and says nothing of a crew sent for it or of a last check the day before.
 */
export function goWordsOn(stage: Stage, today: string): string {
  if (!stage.window || !firstDayPassed(stage, today)) return goWords(stage)
  return `Our first day was ${weekDay(stage.window[0])}. That day has passed. A Go now is a record for that day. Hold moves our start to a new day.`
}
