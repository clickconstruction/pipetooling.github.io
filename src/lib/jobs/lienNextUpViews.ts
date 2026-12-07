/**
 * The Lien desk's To do list seen two ways (punch list #460, step C; the owner's words of 2026-11-30 on the mock-up:
 * *I am between Shape B and Shape C, these both seem like important views, should we offer both for a user?*, and
 * then *Yes, every pick*).
 *
 * One list of rows (`buildLienNextUp`), two groupings of it, never two lists:
 *
 * - **By what you do** (`groupLienNextUpByAct`, the To do view): a section an act, in the order a person works a
 *   stack. *Print and mail*, *Record what was mailed*, *Send for approval*, *Answer what the app found*, *Close out
 *   what passed*, *Follow up and release*, and last *Waiting on someone else*. The leader's own rows lead, as
 *   they always have, under *Approve and sign*.
 * - **By the day** (`groupLienNextUpByDay`, what Date shows): *Today*, *This week*, *By* the next legal day,
 *   *Later*, *The day has passed*, *No legal day*.
 *
 * Every row of the list is in exactly one section of each view, so a row cannot be in one view and missing from the
 * other, and the counts agree (`lienViewRowKeys`). A row this viewer cannot move (its `button` is null) is `waiting`:
 * its own last section by act, and a section's own waiting rows by day, so the list a person works holds only what
 * they can do.
 *
 * Above either view stands **Start here** (`lienStartHere`, v2.9343, the card's call 2): the rows this viewer can
 * move whose last day is today or has passed, lifted out of the list and handed back apart from the rest. A view is
 * then grouped from the rest, so a lifted row is drawn once and the counts still agree.
 *
 * Pure: rows in, sections out. To do draws the first since v2.9094 and Date the second since v2.9337. The grouping by
 * the Board's bins stood behind them until v2.9437 took it out; `lienNextUpByBin.ts` keeps the folds.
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
  /**
   * How many rows the section draws for this viewer to act on, in the word for what a row is here (finding 739):
   * *3 stacks* when a row stands for several papers, *5 papers* when each row is one. The heads outside *Waiting on
   * someone else* add to the tab's number, which counts the same rows.
   */
  countWords: string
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

/** The follow-up section's name. *Follow up on a sent notice* until v2.9163, when a paid lien's release joined the list (punch list #460's call 3). */
export const LIEN_FOLLOW_SECTION_WORDS = 'Follow up and release'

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
  // A filed lien past its payment (v2.9163): the section took the name *Follow up and release* when these joined it.
  make_release: 'follow',
  mail_release_copy: 'follow',
  await_bank: 'follow',
  // Counsel is called about a filed lien nobody paid (v2.9207): a follow-up, beside the release rows.
  call_counsel: 'follow',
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
      return { label: LIEN_FOLLOW_SECTION_WORDS, sub: 'A notice mailed and still unpaid, or a paid lien whose release is owed.' }
    case 'waiting':
      return { label: 'Waiting on someone else', sub: 'Nothing for you to do. Here so nothing is out of sight.' }
  }
}

/** How many papers a row stands for: a fold counts its jobs, a GC's run its notices. */
export const lienRowPapers = (r: Pick<LienNextUpRow, 'jobs' | 'papers'>): number => r.jobs?.length || r.papers || 1
const papersOf = lienRowPapers

/**
 * A head's count (finding 739, the walk of 2026-12-01): the rows under it, never the papers behind them. The tab
 * counts rows, and one head counted its stacks while the next counted the papers in its stack, so three totals stood
 * on one screen. A row that stands for several papers is a stack, and says how many on its own line.
 */
export function lienViewCountWords(rows: ReadonlyArray<Pick<LienNextUpRow, 'jobs' | 'papers'>>): string {
  const n = rows.length
  const stacks = rows.some((r) => lienRowPapers(r) > 1)
  return `${n} ${stacks ? (n === 1 ? 'stack' : 'stacks') : n === 1 ? 'paper' : 'papers'}`
}

/** The soonest day first, a row with no day after the dated ones, then the key, so the order never flips. */
function byDay(a: LienNextUpRow, b: LienNextUpRow): number {
  if (a.dueOn && b.dueOn && a.dueOn !== b.dueOn) return a.dueOn < b.dueOn ? -1 : 1
  if (Boolean(a.dueOn) !== Boolean(b.dueOn)) return a.dueOn ? -1 : 1
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
}

/**
 * What the rows' jobs still owe, each job once (card #479's question of run 24, the owner's pick: once a job). A job
 * with two filed liens owes its money once, so its stack of copies and the head over it read the open amount, never
 * twice it. A stack counts each of its jobs, and a job that is in a stack and in a row of its own is still counted
 * once. A row with no job, a GC's run, adds what the desk gives for it. Null when the desk gave no amounts or
 * nothing is owed.
 *
 * One rule for a section's head and for a stack's own row (`LienDeskNextUp`), so the two never disagree.
 */
export function lienRowsOwed(rows: ReadonlyArray<LienNextUpRow>, amount: LienViewOpts['amount']): number | null {
  if (!amount) return null
  const counted = new Set<string>()
  const once = (jobId: string | null | undefined): boolean => {
    if (!jobId) return true
    if (counted.has(jobId)) return false
    counted.add(jobId)
    return true
  }
  let sum = 0
  for (const r of rows) {
    if (r.jobs?.length) {
      for (const j of r.jobs) if (once(j.jobId)) sum += amount({ ...r, jobId: j.jobId, key: `${r.kind}:${j.jobId}`, jobs: undefined }) ?? 0
    } else if (once(r.jobId)) sum += amount(r) ?? 0
  }
  return sum > 0 ? sum : null
}

const totalOf = lienRowsOwed

function section<K extends string>(key: K, words: { label: string; sub: string }, rows: LienNextUpRow[], waiting: LienNextUpRow[], amount: LienViewOpts['amount']): LienViewSection<K> {
  const all = [...rows, ...waiting]
  const days = all.map((r) => r.dueOn).filter((d): d is string => Boolean(d)).sort()
  return { key, ...words, rows: [...rows].sort(byDay), waiting: [...waiting].sort(byDay), countWords: lienViewCountWords(rows), papers: all.reduce((n, r) => n + papersOf(r), 0), total: totalOf(all, amount), firstDay: days[0] ?? null }
}

/**
 * The leader the rows to send for approval go to, by the name the desk calls him, when they all go to one (finding
 * 740): the name on *Send to Sam for approval*. The list took the name from the papers that already wait on an
 * approval, so a login with none waiting read *the leader*. Null when the rows go to more than one leader, or to none
 * the desk can name.
 */
export function lienSendLeaderName(rows: ReadonlyArray<Pick<LienNextUpRow, 'action' | 'button' | 'serveStage' | 'jobId' | 'jobs'>>, nameOfJob: (jobId: string) => string | null | undefined): string | null {
  const names = new Set<string>()
  for (const r of rows) {
    if (lienActSectionOf(r) !== 'send') continue
    const ids = r.jobs?.length ? r.jobs.map((j) => j.jobId) : r.jobId ? [r.jobId] : []
    for (const id of ids) names.add(nameOfJob(id)?.trim() || '')
  }
  return names.size === 1 ? [...names][0] || null : null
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

/**
 * What a day's head counts (v2.9337, Date's rows by the day): the rows to act on, then how many more wait on someone
 * else, *6 papers, 2 more wait*. A day of waiting rows alone says *2 waiting on someone else*. The first number is
 * the one that adds up to the tab's number, as a head by what you do counts.
 */
export function lienDayCountWords(s: Pick<LienViewSection<LienDaySection>, 'rows' | 'waiting' | 'countWords'>): string {
  const waits = s.waiting.length
  if (!waits) return s.countWords
  if (!s.rows.length) return `${waits} waiting on someone else`
  return `${s.countWords}, ${waits} more ${waits === 1 ? 'waits' : 'wait'}`
}

/** The band's name, above either view. */
export const LIEN_START_HERE_WORDS = 'Start here'

/**
 * Whether a row is lifted into *Start here* (punch list #460, call 2; Taunya's *Yes, every pick on every sheet*,
 * 2026-12-01): this viewer can move it, and its last day is today or has passed. A row with no legal day is never
 * lifted, a closed notice window among them: nothing on it runs out today.
 */
export function lienRowStartsHere(row: Pick<LienNextUpRow, 'button' | 'dueOn' | 'daysLeft'>): boolean {
  return !lienRowWaits(row) && Boolean(row.dueOn) && row.daysLeft != null && row.daysLeft <= 0
}

/** Today's rows first, since their day can still be made. Then the days that passed, the latest first. Then the key. */
function byStart(a: LienNextUpRow, b: LienNextUpRow): number {
  const left = (r: LienNextUpRow) => r.daysLeft ?? 0
  if (left(a) !== left(b)) return left(b) - left(a)
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
}

/** What the band says it holds. The count of days and nothing about what the law makes of them (call 4). */
export function lienStartHereWords(today: number, passed: number): string {
  const one = today + passed === 1
  if (!passed) return one ? 'Its last day is today.' : 'The last day for each is today.'
  if (!today) return one ? 'Its last day has passed.' : 'The last day for each has passed.'
  return `${today} ${today === 1 ? 'is' : 'are'} due today. ${passed} ${passed === 1 ? 'is' : 'are'} past the last day.`
}

export type LienStartHere = {
  /** The band: the lifted rows, today's first. Null when no row is lifted, and then there is no band. */
  start: LienViewSection<'start'> | null
  /** Every other row, in the order it came: what a view is grouped from. */
  rest: LienNextUpRow[]
}

/** *Start here*, lifted out of the list. Every row is in the band or in the rest, never both. */
export function lienStartHere(rows: ReadonlyArray<LienNextUpRow>, opts: Pick<LienViewOpts, 'amount'> = {}): LienStartHere {
  const lifted = rows.filter(lienRowStartsHere)
  if (lifted.length === 0) return { start: null, rest: [...rows] }
  const today = lifted.filter((r) => r.daysLeft === 0).length
  const whole = section('start' as const, { label: LIEN_START_HERE_WORDS, sub: lienStartHereWords(today, lifted.length - today) }, lifted, [], opts.amount)
  return { start: { ...whole, rows: [...lifted].sort(byStart) }, rest: rows.filter((r) => !lienRowStartsHere(r)) }
}

/** Every row a view holds, by key, sorted: two views of one list give the same answer. */
export function lienViewRowKeys(sections: ReadonlyArray<Pick<LienViewSection<string>, 'rows' | 'waiting'>>): string[] {
  return sections.flatMap((s) => [...s.rows, ...s.waiting].map((r) => r.key)).sort()
}
