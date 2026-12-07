/**
 * What a day's cell says in the Calendar's month grid on a phone (punch list #487,
 * to-dos/calendar-month-grid-on-a-phone.md). A cell there is about 70 points wide and cannot hold a name, so it says
 * a count in words, one line a kind: *2 bids due*, *1 stage*. The owner's answer on the mock-up, 2026-12-07: "B. A
 * count in words". The names are read in the day's list under the grid, one tap away. Pure.
 *
 * The kinds, their order, their words and their colours are this one table. A later change of a kind's colour or
 * word is a change here and nowhere else.
 */

export type MonthCellKind = 'bid' | 'stage' | 'callback' | 'followup' | 'timeOff' | 'noShow' | 'planned' | 'workday' | 'recorded'

/** What a day holds, as the month grid already knows it. A layer the page is not showing is passed as nothing. */
export type MonthCellCounts = {
  bids: number
  stages: number
  callbacks: number
  followups: number
  /** The day is time off: the workday layer's own word for it, or '' for none. */
  timeOff: string
  noShow: boolean
  planned: number
  /** A scheduled workday shows on the day. */
  workday: boolean
  /** Recorded time shows on the day. */
  recorded: boolean
}

export type MonthCellLine = {
  kind: MonthCellKind
  /** How many of the kind. 1 for a kind a day holds once. */
  count: number
  /** '2 bids due', '1 stage', 'time off'. */
  words: string
  /** The day's list under the grid draws a row for each thing of this kind. The rest are read in the day window. */
  listed: boolean
  /** CSS variables from `src/index.css`, so a line reads in light and in dark. */
  background: string
  color: string
}

type KindRow = { kind: MonthCellKind; one: string; many: string; counted: boolean; listed: boolean; background: string; color: string }

/** The order a cell reads in: what is due first, then the person's own day. */
export const MONTH_CELL_KINDS: readonly KindRow[] = [
  // The five kinds the mock-up drew, in its colours.
  { kind: 'bid', one: 'bid due', many: 'bids due', counted: true, listed: true, background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' },
  { kind: 'stage', one: 'stage', many: 'stages', counted: true, listed: true, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)' },
  { kind: 'callback', one: 'callback', many: 'callbacks', counted: true, listed: true, background: 'var(--bg-teal-tint)', color: 'var(--text-teal-700)' },
  { kind: 'followup', one: 'follow-up', many: 'follow-ups', counted: true, listed: true, background: 'var(--bg-violet-tint)', color: 'var(--text-violet-700)' },
  { kind: 'timeOff', one: 'time off', many: 'time off', counted: false, listed: true, background: 'var(--bg-muted)', color: 'var(--text-muted)' },
  // The person's own day, which the mock-up did not draw: each in the colour its chip has on a desk.
  { kind: 'noShow', one: 'no-show', many: 'no-show', counted: false, listed: false, background: 'var(--bg-orange-tint)', color: 'var(--text-orange-800)' },
  { kind: 'planned', one: 'planned', many: 'planned', counted: true, listed: false, background: 'var(--bg-indigo-tint)', color: 'var(--text-indigo-800)' },
  { kind: 'workday', one: 'workday', many: 'workday', counted: false, listed: false, background: 'var(--bg-emerald-tint)', color: 'var(--text-emerald-800)' },
  { kind: 'recorded', one: 'recorded', many: 'recorded', counted: false, listed: false, background: 'var(--bg-slate-tint)', color: 'var(--text-gray-800)' },
]

/** A kind's colour, for the dot on its row in the day's list. */
export function monthCellKindColor(kind: MonthCellKind): string {
  return MONTH_CELL_KINDS.find((k) => k.kind === kind)?.color ?? 'var(--text-muted)'
}

function countOf(kind: MonthCellKind, c: MonthCellCounts): number {
  const whole = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)
  switch (kind) {
    case 'bid':
      return whole(c.bids)
    case 'stage':
      return whole(c.stages)
    case 'callback':
      return whole(c.callbacks)
    case 'followup':
      return whole(c.followups)
    case 'timeOff':
      return c.timeOff.trim() ? 1 : 0
    case 'noShow':
      return c.noShow ? 1 : 0
    case 'planned':
      return whole(c.planned)
    case 'workday':
      return c.workday ? 1 : 0
    case 'recorded':
      return c.recorded ? 1 : 0
  }
}

/** A day's lines, one a kind the day holds, in the table's order. A day that holds nothing has no line. */
export function monthCellLines(counts: MonthCellCounts): MonthCellLine[] {
  const out: MonthCellLine[] = []
  for (const row of MONTH_CELL_KINDS) {
    const count = countOf(row.kind, counts)
    if (count === 0) continue
    const words = row.counted ? `${count} ${count === 1 ? row.one : row.many}` : row.one
    out.push({ kind: row.kind, count, words, listed: row.listed, background: row.background, color: row.color })
  }
  return out
}

/** The lines as one phrase, for the cell's name and the head of the day's list: '3 bids due, 1 stage'. */
export function monthCellWordsJoined(lines: readonly MonthCellLine[]): string {
  return lines.map((l) => l.words).join(', ')
}

/** How many rows the day's list holds, in words, for its head: '1 thing', '6 things'. Nothing for none. */
export function monthDayCountWords(rows: number): string {
  if (!Number.isFinite(rows) || rows < 1) return ''
  return rows === 1 ? '1 thing' : `${Math.floor(rows)} things`
}
