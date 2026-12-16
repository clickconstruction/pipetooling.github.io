/**
 * What a press of our own hears back after it tells a job's people of a change (punch list #494, PR 3). The function
 * `notify-job-change` answers counts and never a name. This file reads that answer and writes the few words a press
 * adds to its own notice. Pure: `tellJobIo.ts` makes the call.
 */

/**
 * The kinds of change a press of ours may tell a job's people of. Each names the record the function reads back.
 * `change_order_signed` is a change order of ours the customer signed, by its estimate. `gc_change_order_signed` is an
 * owner's change order on the GC desk, signed. `rfi_answered` is an answered RFI on the GC desk. `day_moved` is a
 * block of the schedule the caller just moved, by its id or its linked group's.
 */
export type TellJobKind = 'change_order_signed' | 'gc_change_order_signed' | 'rfi_answered' | 'day_moved'

/** What the press asks: the kind of change and the record's id. Never the words. */
export interface TellJobAsk {
  kind: TellJobKind
  id: string
}

/** What the function answered. */
export interface JobTold {
  /** How many people the change was for and now holds on the job until they press **I saw it**. */
  told: number
  /** Of those, how many phones took the push now. */
  pushed: number
  /** Of those, how many are held for their hours. */
  held: number
  /** True when the job's people were told of this change before, and nobody is told again. */
  already: boolean
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)

/** The function's answer as a `JobTold`; null for an answer that is not one, a refusal included. */
export function jobToldOf(answer: unknown): JobTold | null {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return null
  const a = answer as Record<string, unknown>
  if (a.success !== true) return null
  return { told: count(a.told), pushed: count(a.pushed), held: count(a.held), already: a.already === true }
}

/**
 * The words a press adds to its own notice: *Told 3 on the job.* Empty when nobody was told now, which is also what a
 * failed call reads as: the press itself is kept either way, and the office's line on the job says who knows.
 */
export function toldOnJobWords(told: JobTold | null | undefined): string {
  const n = told?.told ?? 0
  return n > 0 ? `Told ${n} on the job.` : ''
}

/** A press's own notice with the tell's words after it. */
export function withToldWords(notice: string, told: JobTold | null | undefined): string {
  const words = toldOnJobWords(told)
  return words ? `${notice.trim()} ${words}` : notice
}

/**
 * The words a saved move of the schedule adds: *Told 1 person their day moved.* Only the people whose own days changed
 * are told, so the count is of them. Empty when nobody was told now.
 */
export function toldDayMovedWords(told: JobTold | null | undefined): string {
  const n = told?.told ?? 0
  if (n <= 0) return ''
  return n === 1 ? 'Told 1 person their day moved.' : `Told ${n} people their days moved.`
}

/**
 * Says a saved move's tell when it answers, through the screen's own notice. The move never waits on it: the tell is
 * handed over as it runs, and one that fails or tells nobody says nothing.
 */
export function sayDayMoved(told: Promise<JobTold | null> | null | undefined, say: (words: string, type: 'success') => void): void {
  if (!told) return
  void told
    .then((answer) => {
      const words = toldDayMovedWords(answer)
      if (words) say(words, 'success')
    })
    .catch(() => undefined)
}
