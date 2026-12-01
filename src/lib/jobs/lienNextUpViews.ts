/**
 * The Lien desk's To do list seen two ways (punch list #460, step C; the owner's words of 2026-11-30 on the mock-up:
 * *I am between Shape B and Shape C, these both seem like important views, should we offer both for a user?*, and
 * then *Yes, every pick*).
 *
 * One list of rows (`buildLienNextUp`), two groupings of it, never two lists:
 *
 * - **By what you do** (`groupLienNextUpByAct`, the To do view): a section an act, in the order a person works a
 *   stack. *Print and mail*, *Record what was mailed*, *Send for approval*, *Answer what the app found*, *Close out
 *   what passed*, *Follow up on a sent notice*, and last *Waiting on someone else*. The leader's own rows lead, as
 *   they always have, under *Approve and sign*.
 * - **By the day** (`groupLienNextUpByDay`, what Date shows): *Today*, *This week*, *By* the next legal day,
 *   *Later*, *The day has passed*, *No legal day*.
 *
 * Every row of the list is in exactly one section of each view, so a row cannot be in one view and missing from the
 * other, and the counts agree (`lienViewRowKeys`). A row this viewer cannot move (its `button` is null) is `waiting`:
 * its own last section by act, and a section's own waiting rows by day, so the list a person works holds only what
 * they can do.
 *
 * Pure: rows in, sections out. Nothing is drawn here and no screen reads it yet (step D draws To do from it, step F
 * Date). The grouping by the Board's bins (`lienNextUpByBin.ts`) stands until then.
 */
import { formatYmdMonthDay } from './billedExpectedPay'
import { lienRowWaits, type LienNextUpAction, type LienNextUpRow } from './lienNextUp'

/** The sections of To do by what you do, in their order. `yours` is the leader's own: an approval, a signature. */
export type LienActSection = 'yours' | 'print' | 'record' | 'send' | 'answer' | 'close' | 'follow' | 'waiting'

/** The sections of the list by the day, in their order. */
export type LienDaySection = 'today' | 'week' | 'next' | 'later' | 'passed' | 'none'

export type LienViewSection<K extends string> = {
  key: K
  /** The section's name: *Print and mail*, *By Dec 15*. */
  label: string
  /** One line that says what the section holds. */
  sub: string
  /** The rows this viewer can act on, the soonest day first. */
  rows: LienNextUpRow[]
  /** The rows that wait on someone else. By act they are the `waiting` section's own rows and this is empty. */
  waiting: LienNextUpRow[]
  /** How many papers the rows stand for: a run or a fold counts its jobs. */
  papers: number
  /** What the rows' jobs still owe; null when the desk gave no amounts or nothing is owed. */
  total: number | null
  /** The soonest last day among the rows (YYYY-MM-DD); null when none has a day. */
  firstDay: string | null
}

export type LienViewOpts = {
  /** What a row's job still owes. Absent, no section has a total. */
  amount?: (row: LienNextUpRow) => number | null
  /** The leader's first name, for *Send to Sam for approval*. Absent or blank, *the leader*. */
  leader?: string | null
}

/** The act a row asks for, by its action. An approval, a signature and a pen record are the leader's own. */
const ACT_OF: Record<LienNextUpAction, Exclude<LienActSection, 'waiting'>> = {
  approve: 'yours',
  sign: 'yours',
  confirm_pen: 'yours',
  send: 'print',
  send_run: 'print',
  file_affidavit: 'print',
  // A filed lien's copies: printed first, then their mail numbers. The row's stage says which (`lienActSectionOf`).
  record_service: 'print',
  record_mailing: 'record',
  add_tracking: 'record',
  draft: 'send',
  draft_late: 'send',
  find_owner: 'answer',
  fix_property: 'answer',
  send_notice: 'answer',
  review_hold: 'answer',
  mail_needs_you: 'answer',
  record_retainage: 'answer',
  note_missed: 'close',
  courtesy: 'follow',
  letter_two: 'follow',
  promise: 'follow',
}

/** The section of To do a row stands in. A row with no press for this viewer waits on someone else, whatever it asks. */
export function lienActSectionOf(row: Pick<LienNextUpRow, 'action' | 'button' | 'serveStage'>): LienActSection {
  if (lienRowWaits(row)) return 'waiting'
  if (row.action === 'record_service' && row.serveStage === 'record') return 'record'
  return ACT_OF[row.action]
}

const ACT_ORDER: ReadonlyArray<LienActSection> = ['yours', 'print', 'record', 'send', 'answer', 'close', 'follow', 'waiting']

function actWords(key: LienActSection, leader: string): { label: string; sub: string } {
  switch (key) {
    case 'yours':
      return { label: 'Approve and sign', sub: 'Only you can do these. The office waits on each one.' }
    case 'print':
      return { label: 'Print and mail', sub: 'Each stack has its own press.' }
    case 'record':
      return { label: 'Record what was mailed', sub: 'A printed paper counts as mailed once its mail number is in.' }
    case 'send':
      return { label: `Send to ${leader} for approval`, sub: `Drafted and not yet seen by ${leader}.` }
    case 'answer':
      return { label: 'Answer what the app found', sub: 'Each paper is stopped on one question.' }
    case 'close':
      return { label: 'Close out what passed', sub: 'The day went by. Each needs a decision on the record.' }
    case 'follow':
      return { label: 'Follow up on a sent notice', sub: 'Mailed and still unpaid. None has a legal day.' }
    case 'waiting':
      return { label: 'Waiting on someone else', sub: 'Nothing for you to do. Here so nothing is out of sight.' }
  }
}

/** How many papers a row stands for: a run or a fold counts its jobs. */
const papersOf = (r: LienNextUpRow): number => (r.jobs?.length ? r.jobs.length : 1)

/** The soonest day first, a row with no day after the dated ones, then the key, so the order never flips. */
function byDay(a: LienNextUpRow, b: LienNextUpRow): number {
  if (a.dueOn && b.dueOn && a.dueOn !== b.dueOn) return a.dueOn < b.dueOn ? -1 : 1
  if (Boolean(a.dueOn) !== Boolean(b.dueOn)) return a.dueOn ? -1 : 1
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
}

function totalOf(rows: ReadonlyArray<LienNextUpRow>, amount: LienViewOpts['amount']): number | null {
  if (!amount) return null
  let sum = 0
  for (const r of rows) {
    if (r.jobs?.length) for (const j of r.jobs) sum += amount({ ...r, jobId: j.jobId, key: `${r.kind}:${j.jobId}`, jobs: undefined }) ?? 0
    else sum += amount(r) ?? 0
  }
  return sum > 0 ? sum : null
}

function section<K extends string>(key: K, words: { label: string; sub: string }, rows: LienNextUpRow[], waiting: LienNextUpRow[], amount: LienViewOpts['amount']): LienViewSection<K> {
  const all = [...rows, ...waiting]
  const days = all.map((r) => r.dueOn).filter((d): d is string => Boolean(d)).sort()
  return { key, ...words, rows: [...rows].sort(byDay), waiting: [...waiting].sort(byDay), papers: all.reduce((n, r) => n + papersOf(r), 0), total: totalOf(all, amount), firstDay: days[0] ?? null }
}

/** To do by what you do: a section an act, in the order a person works a stack. A section with no row is left out. */
export function groupLienNextUpByAct(rows: ReadonlyArray<LienNextUpRow>, opts: LienViewOpts = {}): LienViewSection<LienActSection>[] {
  const leader = opts.leader?.trim() || 'the leader'
  const held = new Map<LienActSection, LienNextUpRow[]>()
  for (const r of rows) {
    const key = lienActSectionOf(r)
    const list = held.get(key)
    if (list) list.push(r)
    else held.set(key, [r])
  }
  return ACT_ORDER.filter((key) => held.has(key)).map((key) => section(key, actWords(key, leader), held.get(key)!, [], opts.amount))
}

/** The section of the list by the day a row stands in. `nextDay` is the soonest day past this week, or null. */
export function lienDaySectionOf(row: Pick<LienNextUpRow, 'dueOn' | 'daysLeft'>, nextDay: string | null): LienDaySection {
  if (!row.dueOn || row.daysLeft == null) return 'none'
  if (row.daysLeft < 0) return 'passed'
  if (row.daysLeft === 0) return 'today'
  if (row.daysLeft <= 7) return 'week'
  return row.dueOn === nextDay ? 'next' : 'later'
}

const DAY_ORDER: ReadonlyArray<LienDaySection> = ['today', 'week', 'next', 'later', 'passed', 'none']

function dayWords(key: LienDaySection, nextDay: string | null): { label: string; sub: string } {
  switch (key) {
    case 'today':
      return { label: 'Today', sub: 'Due before the day ends.' }
    case 'week':
      return { label: 'This week', sub: 'Due in the next seven days.' }
    case 'next':
      return { label: `By ${formatYmdMonthDay(nextDay ?? '')}`, sub: 'The next legal day after this week.' }
    case 'later':
      return { label: 'Later', sub: 'Due after that.' }
    case 'passed':
      return { label: 'The day has passed', sub: 'Each needs a decision on the record.' }
    case 'none':
      return { label: 'No legal day', sub: 'Nothing here runs out. Do them when the dated ones are done.' }
  }
}

/** The list by the day. A section holds the rows this viewer can act on and, apart, the ones that wait on someone else. */
export function groupLienNextUpByDay(rows: ReadonlyArray<LienNextUpRow>, opts: LienViewOpts = {}): LienViewSection<LienDaySection>[] {
  // The next legal day: the soonest one past this week, among every row, so a waiting row can name it too.
  const nextDay = rows.filter((r) => r.dueOn && r.daysLeft != null && r.daysLeft > 7).map((r) => r.dueOn!).sort()[0] ?? null
  const held = new Map<LienDaySection, { rows: LienNextUpRow[]; waiting: LienNextUpRow[] }>()
  for (const r of rows) {
    const key = lienDaySectionOf(r, nextDay)
    const part = held.get(key) ?? { rows: [], waiting: [] }
    if (!lienRowWaits(r)) part.rows.push(r)
    else part.waiting.push(r)
    held.set(key, part)
  }
  return DAY_ORDER.filter((key) => held.has(key)).map((key) => section(key, dayWords(key, nextDay), held.get(key)!.rows, held.get(key)!.waiting, opts.amount))
}

/** Every row a view holds, by key, sorted: two views of one list give the same answer. */
export function lienViewRowKeys(sections: ReadonlyArray<Pick<LienViewSection<string>, 'rows' | 'waiting'>>): string[] {
  return sections.flatMap((s) => [...s.rows, ...s.waiting].map((r) => r.key)).sort()
}
