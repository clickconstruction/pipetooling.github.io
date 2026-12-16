/**
 * The Console, how much waits where (punch list #463, step 2). From what each side of each step read: the
 * side as it is drawn, the bar that sets its count against the fullest line on its side, a band's two totals,
 * the three tiles over the chart and the hand-offs. No React, no Supabase.
 *
 * A side with nothing on it says which kind of nothing it is, so a reader can tell *no robot does this step*
 * from *the robot has caught up* and from *nobody counts this yet*:
 *   - `none`: nobody on this side does the step.
 *   - `note` and `fact`: work that makes no line. A robot that answers when asked, or the crews out today.
 *   - `no_count`: a line the app keeps no count of yet. The chain says so, and step 7 gives each its count.
 *   - `not_wired`: a line the app counts on another page, which the Console does not read yet (step 3 goes a band at a time).
 *   - `unread`: a line with a reader that has not answered, or that failed.
 *   - `clear`: read, and nothing waits.
 *   - `line`: read, with its count.
 */
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import type { ConsoleBand, ConsoleDoor, ConsoleSide, ConsoleSideKey, ConsoleStep, RobotState } from './consoleChain'

/** What a reader gave for one side of one step. */
export type SideRead = {
  /** How many wait. */
  count: number
  /** The day the oldest of them started to wait, where the reader knows it. */
  oldestYmd?: string | null
  /** A robot's state, where its reader knows it. */
  state?: RobotState | null
  /** Of a robot's line, how many wait on a person: the hand-off. They are counted on the people's side too. */
  handOff?: number
  /** One more sentence from the reader, said under the count. */
  more?: string | null
}

/** Every read so far, keyed by `sideKey(step, side)`. A key with no entry has not been read. */
export type ConsoleReads = ReadonlyMap<string, SideRead>

export const sideKey = (stepKey: string, side: ConsoleSideKey): string => `${stepKey}:${side}`

export type SideLoad =
  | { kind: 'none'; words: string }
  | { kind: 'note' | 'fact'; words: string; state: RobotState | null }
  | { kind: 'no_count'; words: string; door: ConsoleDoor | null }
  | { kind: 'not_wired'; words: string; door: ConsoleDoor | null }
  | { kind: 'unread'; words: string; door: ConsoleDoor | null }
  | { kind: 'clear'; words: string; state: RobotState | null; door: ConsoleDoor | null }
  | {
      kind: 'line'
      count: number
      /** "permits to skim", fitted to the count. */
      unit: string
      /** The count against the fullest line on its side, 0 to 1. */
      share: number
      oldestYmd: string | null
      state: RobotState | null
      handOff: number
      more: string | null
      door: ConsoleDoor | null
    }

export const NOTHING_WORDS: Record<ConsoleSideKey, string> = { robots: 'Nothing here for a robot', people: 'Nothing here for a person' }
export const NO_COUNT_WORDS: Record<ConsoleSideKey, string> = { robots: 'Not read yet', people: 'No count yet' }
/** A line counted on another page that the Console does not read yet. The press still opens the page that counts it. */
export const NOT_WIRED_WORDS: Record<ConsoleSideKey, string> = { robots: 'Not read yet', people: 'Not read here yet' }
export const UNREAD_WORDS = 'Reading…'
export const CLEAR_WORDS: Record<ConsoleSideKey, string> = { robots: 'Caught up. Nothing in line.', people: 'Nothing waiting.' }

const sideOf = (step: ConsoleStep, side: ConsoleSideKey): ConsoleSide => (side === 'robots' ? step.robots : step.people)
const countOf = (read: SideRead | undefined): number => (read && Number.isFinite(read.count) && read.count > 0 ? Math.floor(read.count) : 0)

/** The fullest line on each side, over every step of the chain. The bars are cut to it. Never under 1. */
export function fullestLines(chain: readonly ConsoleBand[], reads: ConsoleReads): Record<ConsoleSideKey, number> {
  const out: Record<ConsoleSideKey, number> = { robots: 1, people: 1 }
  for (const band of chain) {
    for (const step of band.steps) {
      for (const side of ['robots', 'people'] as const) {
        if (sideOf(step, side).kind !== 'line') continue
        out[side] = Math.max(out[side], countOf(reads.get(sideKey(step.key, side))))
      }
    }
  }
  return out
}

/** The readers the page has given a read. With no list, every named reader counts as wired. */
export type WiredReaders = ReadonlySet<string> | null | undefined
const isWired = (reader: string, wired: WiredReaders): boolean => wired == null || wired.has(reader)

/** One side of one step, as it is drawn. */
export function sideLoad(step: ConsoleStep, side: ConsoleSideKey, reads: ConsoleReads, fullest: Record<ConsoleSideKey, number>, wired?: WiredReaders): SideLoad {
  const s = sideOf(step, side)
  if (s.kind === 'none') return { kind: 'none', words: NOTHING_WORDS[side] }
  const read = reads.get(sideKey(step.key, side))
  if (s.kind === 'note' || s.kind === 'fact') return { kind: s.kind, words: s.words, state: read?.state ?? null }
  if (s.reader == null) return { kind: 'no_count', words: NO_COUNT_WORDS[side], door: s.door }
  if (!isWired(s.reader, wired)) return { kind: 'not_wired', words: NOT_WIRED_WORDS[side], door: s.door }
  if (!read) return { kind: 'unread', words: UNREAD_WORDS, door: s.door }
  const count = countOf(read)
  if (count === 0) return { kind: 'clear', words: CLEAR_WORDS[side], state: read.state ?? null, door: s.door }
  return {
    kind: 'line',
    count,
    unit: pluralNoun([s.unit[0], s.unit[1]], count),
    share: Math.min(1, count / Math.max(1, fullest[side])),
    oldestYmd: read.oldestYmd ?? null,
    state: read.state ?? null,
    handOff: Math.min(count, Math.max(0, Math.floor(read.handOff ?? 0))),
    more: (read.more ?? '').trim() || null,
    door: s.door,
  }
}

/** A band's two totals, which stay on its bar when its steps are folded. */
export function bandTotals(band: ConsoleBand, reads: ConsoleReads): Record<ConsoleSideKey, number> {
  const out: Record<ConsoleSideKey, number> = { robots: 0, people: 0 }
  for (const step of band.steps) {
    for (const side of ['robots', 'people'] as const) {
      if (sideOf(step, side).kind === 'line') out[side] += countOf(reads.get(sideKey(step.key, side)))
    }
  }
  return out
}

/** A count as the page says it, with its thousands grouped: 1,204 (finding 885). The tiles and a step's own count read the same way. */
export const countSaid = (count: number): string => count.toLocaleString('en-US')

/** "12 in line" and "1,204 waiting", the two numbers on a band's bar. */
export function bandTotalWords(totals: Record<ConsoleSideKey, number>): Record<ConsoleSideKey, string> {
  return { robots: `${countSaid(totals.robots)} in line`, people: `${countSaid(totals.people)} waiting` }
}

/** The three tiles over the chart. */
export type ConsoleTiles = {
  /** `noDay` is how many of the side's counted lines, with something on them, state no day (finding 887). */
  robots: { inLine: number; running: number; stopped: number; oldestYmd: string | null; noDay: number }
  people: { waiting: number; steps: number; oldestYmd: string | null; noDay: number }
  /** Lines the chain names that nobody counts yet, on either side. */
  noCount: number
  /** Lines with a reader that have not answered. While any is out, the tiles' sums are still growing. */
  unread: number
  /** Lines the app counts on another page that the Console does not read yet. */
  notWired: number
}

const older = (a: string | null, b: string | null | undefined): string | null => (b && (!a || b < a) ? b : a)

export function consoleTiles(chain: readonly ConsoleBand[], reads: ConsoleReads, wired?: WiredReaders): ConsoleTiles {
  const out: ConsoleTiles = { robots: { inLine: 0, running: 0, stopped: 0, oldestYmd: null, noDay: 0 }, people: { waiting: 0, steps: 0, oldestYmd: null, noDay: 0 }, noCount: 0, unread: 0, notWired: 0 }
  for (const band of chain) {
    for (const step of band.steps) {
      for (const side of ['robots', 'people'] as const) {
        const s = sideOf(step, side)
        const read = reads.get(sideKey(step.key, side))
        // A robot that makes no line still has a state: the morning read can be stopped with nothing in line.
        if (side === 'robots' && read?.state === 'running') out.robots.running += 1
        if (side === 'robots' && read?.state === 'stopped') out.robots.stopped += 1
        if (s.kind !== 'line') continue
        if (s.reader == null) {
          out.noCount += 1
          continue
        }
        if (!isWired(s.reader, wired)) {
          out.notWired += 1
          continue
        }
        if (!read) {
          out.unread += 1
          continue
        }
        const count = countOf(read)
        if (count === 0) continue
        // A line with something on it and no day: an older wait can stand on it, so the tile's oldest is not the page's.
        const noDay = read.oldestYmd ? 0 : 1
        if (side === 'robots') {
          out.robots.inLine += count
          out.robots.oldestYmd = older(out.robots.oldestYmd, read.oldestYmd)
          out.robots.noDay += noDay
        } else {
          out.people.waiting += count
          out.people.steps += 1
          out.people.oldestYmd = older(out.people.oldestYmd, read.oldestYmd)
          out.people.noDay += noDay
        }
      }
    }
  }
  return out
}

/** Whole days from a day to today. Null for no day, and never under zero. */
export function daysWaited(ymd: string | null | undefined, todayYmd: string): number | null {
  if (!ymd) return null
  const a = Date.parse(`${ymd.slice(0, 10)}T00:00:00Z`)
  const b = Date.parse(`${todayYmd}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

/** What a tile's oldest sentence opens with when some of its lines state no day: it is the oldest of the rest, and says so. */
export const OLDEST_AMONG_WORDS = 'Of the lines that say how long, the oldest'

/**
 * "The oldest has waited 12 days." Null when the reader does not know. With `among`, the sentence says it is the
 * oldest of the lines that state a day (finding 887): a tile sums lines, and one that states none can hold an older wait.
 */
export function oldestWords(ymd: string | null | undefined, todayYmd: string, among = false): string | null {
  const days = daysWaited(ymd, todayYmd)
  if (days == null) return null
  const subject = among ? OLDEST_AMONG_WORDS : 'The oldest'
  if (days === 0) return `${subject} came in today.`
  return `${subject} has waited ${val('oldest', `${days} ${pluralNoun('day', days)}`)}.`
}

/** Under the robots' tile: "1 running · 0 stopped", and how long the oldest has waited, of every line or of the lines that say. */
export function robotsTileWords(t: ConsoleTiles['robots'], todayYmd: string): string {
  const oldest = oldestWords(t.oldestYmd, todayYmd, t.noDay > 0)
  return `${val('running', String(t.running))} running · ${val('stopped', String(t.stopped))} stopped${oldest ? `. ${oldest}` : '.'}`
}

/** Under the people's tile: "across 31 steps", and how long the oldest has waited, of every line or of the lines that say. */
export function peopleTileWords(t: ConsoleTiles['people'], todayYmd: string): string {
  const oldest = oldestWords(t.oldestYmd, todayYmd, t.noDay > 0)
  return `Across ${val('steps', String(t.steps))} ${pluralNoun('step', t.steps)}${oldest ? `. ${oldest}` : '.'}`
}

/** A robot's line that waits on a person: "2 need a person". Null when none does. */
export function handOffWords(handOff: number): string | null {
  if (handOff <= 0) return null
  return `${val('hand_off', countSaid(handOff))} ${handOff === 1 ? 'needs' : 'need'} a person`
}

/** How many of the chain's lines are counted, of how many it names: "31 of 48 lines counted". */
export function countedWords(chain: readonly ConsoleBand[]): string {
  let lines = 0
  let counted = 0
  for (const band of chain) {
    for (const step of band.steps) {
      for (const s of [step.robots, step.people]) {
        if (s.kind !== 'line') continue
        lines += 1
        if (s.reader != null) counted += 1
      }
    }
  }
  return `${val('counted', String(counted))} of ${val('lines', String(lines))} lines counted`
}
