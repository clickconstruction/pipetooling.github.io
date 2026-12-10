import type { GcProject, GcState } from '../types'
import { markState, milestoneHitRate, milestoneRows, mondayOf } from './schedule'

/**
 * The schedule's two measures over a calendar quarter and over every project at once (punch list #506, the
 * Dashboard's *Milestones made* and *Done as planned* tiles). A project's Schedule tab reads each over the whole job
 * (`milestoneHitRate`) or the last weeks (`lookAheadReliability`). A quarter is a span a person can set against the
 * one before, so these count by the same rules inside a quarter: a milestone by the day it is due, a look-ahead mark
 * by its week. Pure: the caller hands in the board's state with each project's schedule laid over it.
 */

export type QuarterSpan = { start: string; end: string }

const pad = (n: number): string => String(n).padStart(2, '0')

/** The calendar quarter a day falls in: January to March, April to June, and so on. */
export function quarterOf(ymd: string): QuarterSpan {
  const year = Number(ymd.slice(0, 4))
  const first = Math.floor((Number(ymd.slice(5, 7)) - 1) / 3) * 3 + 1
  const last = first + 2
  const lastDay = new Date(Date.UTC(year, last, 0)).getUTCDate()
  return { start: `${year}-${pad(first)}-01`, end: `${year}-${pad(last)}-${pad(lastDay)}` }
}

/** The quarter before a quarter. */
export function quarterBefore(span: QuarterSpan): QuarterSpan {
  const year = Number(span.start.slice(0, 4))
  const month = Number(span.start.slice(5, 7))
  return quarterOf(month === 1 ? `${year - 1}-10-01` : `${year}-${pad(month - 3)}-01`)
}

const within = (ymd: string, span: QuarterSpan): boolean => ymd >= span.start && ymd <= span.end

/**
 * Milestones made: of the milestones due in the span and already decided (met, or late with the grace passed), how
 * many were met on time. A milestone still due is counted in neither number, as on the Schedule tab.
 */
export function milestonesMadeIn(state: GcState, projects: readonly GcProject[], span: QuarterSpan): { hit: number; of: number } {
  let hit = 0
  let of = 0
  for (const project of projects) {
    const rate = milestoneHitRate(milestoneRows(state, project).filter((r) => within(r.due, span)))
    hit += rate.hit
    of += rate.of
  }
  return { hit, of }
}

/**
 * Done as planned: of the look-ahead marks our superintendent verified for a week in the span, how many were done. A
 * week still ahead is not counted, and a mark not yet verified is counted in neither number, as on the Schedule tab.
 */
export function doneAsPlannedIn(state: GcState, projects: readonly GcProject[], span: QuarterSpan): { done: number; of: number } {
  const thisWeek = mondayOf(state.today)
  let done = 0
  let of = 0
  for (const project of projects) {
    for (const mark of project.schedule?.lookAhead ?? []) {
      if (!mark.verifiedOn || mark.weekOf > thisWeek || !within(mark.weekOf, span)) continue
      of += 1
      if (markState(mark) === 'done') done += 1
    }
  }
  return { done, of }
}
