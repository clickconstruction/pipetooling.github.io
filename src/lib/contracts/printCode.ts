/**
 * A printed signing code (punch list #458, step 8). A window's code lives while its window shows. A printed code is
 * made to hang on a wall: its maker sets the day it ends and how many papers it may make, and the sheet says the day
 * (the owner's answers of 2026-11-30 to calls 3 and 9). This file is what the press, the sheet and the list work out
 * and say.
 *
 *   - **The day it ends.** The maker picks a day, and the code works through the end of that day, company time
 *     (`printCodeEndsAt`). The days offered are the ones the function will take (`printCodeDayBounds`), and a pick is
 *     checked by the function's own rule before it is posted (`printCodeLifeHold`), so the two never disagree.
 *   - **The limit.** A whole number of papers, from 1 to the most a printed code may make.
 *   - **The sheet.** Our company, the paper's name, the code, the day it works through and who to ask
 *     (`printCodeSheet`). Never the site: the scan's own first page names none either.
 *   - **The list.** Every printed code that still works, soonest to end first: its paper, its site, its day, papers
 *     made of its limit and who made it (`printCodeLines`, `printCodeLineWords`). A code that was ended or whose day
 *     is over is left off. One that has made every paper it may stays, marked, until its day or **End**.
 *
 * The token in a code is kept nowhere, so a sheet is drawn only while the window that made its code shows. A lost
 * sheet is ended and made again.
 *
 * Pure: no React, no supabase, no clock of its own. The calls are `printCodeIo.ts`. The code's own rules are
 * `supabase/functions/_shared/signingCode.ts`.
 */
import { calendarYmdInAppTzFromIso, endOfYmdInAppTzMs, formatWorkDateYmdFriendly, formatWorkDateYmdWeekdayLongFriendly, todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { rowIsForSite, type DevelopmentNames, type PaperSite } from '../addresses/paperSite'
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import {
  SIGNING_CODE_PRINT_MAX_DAYS,
  SIGNING_CODE_PRINT_MAX_PAPERS,
  SIGNING_CODE_PRINT_MIN_MINUTES,
  SIGNING_CODE_PRINT_PAPERS_START,
  signingCodeIsFull,
  signingCodeLife,
  signingCodeState,
} from '../../../supabase/functions/_shared/signingCode'

export { SIGNING_CODE_PRINT_MAX_DAYS, SIGNING_CODE_PRINT_MAX_PAPERS, SIGNING_CODE_PRINT_PAPERS_START }

/**
 * How often the list of printed codes reads again while its page is in front, in ms (finding 1015). A walk-up takes a
 * paper on their own phone, so the list's counts move with nobody pressing here. The Signing code window reads every
 * four seconds because someone stands at it; a list on a page that stays open reads slowly.
 */
export const PRINT_CODES_READ_MS = 30_000

/** How many days out a printed code's end starts, before its maker changes it. */
export const PRINT_CODE_DAYS_START = 30

/**
 * The room left between this device's clock and the function's, in ms. A day is offered only when its end clears the
 * function's own bounds by this much, so a clock a few minutes off never has a pick refused.
 */
export const PRINT_CODE_CLOCK_ROOM_MS = 5 * 60000

/** The words of the press, the window, the sheet and the list. */
export const PRINT_CODE_WORDS = {
  section: 'Printed signing codes',
  lead: 'A code to print and hang up. It works until the day you set, for as many papers as you set.',
  make: 'Make a code to print',
  title: 'Code to print',
  paper: 'Paper',
  site: 'Site',
  ends: 'Works through',
  limit: 'Papers it may make',
  endsLabel: 'the last day the code works',
  limitLabel: 'how many papers the code may make',
  makeNow: 'Make the code',
  making: 'Making the code…',
  print: 'Print the sheet',
  close: 'Close',
  once: 'Print it before you close this window. The app keeps no copy of the code, so the sheet cannot be drawn again.',
  scan: 'Scan to read and sign',
  end: 'End',
  ending: 'Ending…',
  full: 'Full',
  mine: 'you',
  listTitle: 'Printed codes that still work',
  closeX: 'Close the code to print',
  setNote: 'The signer reads nothing about the site. The sheet says the day the code stops working.',
  endsHint: 'The code works through the end of this day.',
  limitHint: 'Each person who types in takes one.',
  made: 'The code is made. Print the sheet and hang it where people sign.',
  ended: 'Ended. Take its sheets down.',
} as const

// ── The day it ends ───────────────────────────────────────────────────────────────────────────────────────────────────

/** The instant a printed code ends for a picked day: the last moment of that day, company time. Null for no day. */
export function printCodeEndsAt(ymd: string): string | null {
  const ms = endOfYmdInAppTzMs(ymd)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

/**
 * The days a printed code may end on, and the day the pick starts on. The first is the earliest day whose end is far
 * enough off for the function to take it: today, but for the last minutes before midnight. The last is the latest day
 * whose end is inside the most days a printed code may run. Both keep `PRINT_CODE_CLOCK_ROOM_MS` clear.
 */
export function printCodeDayBounds(nowMs: number): { min: string; max: string; start: string } {
  const today = todayYmdInAppTz(new Date(nowMs))
  const earliest = nowMs + SIGNING_CODE_PRINT_MIN_MINUTES * 60000 + PRINT_CODE_CLOCK_ROOM_MS
  const latest = nowMs + SIGNING_CODE_PRINT_MAX_DAYS * 86400000 - PRINT_CODE_CLOCK_ROOM_MS
  let min = today
  while (endOfYmdInAppTzMs(min) < earliest) min = ymdAddDays(min, 1)
  let max = ymdAddDays(today, SIGNING_CODE_PRINT_MAX_DAYS)
  while (max > min && endOfYmdInAppTzMs(max) > latest) max = ymdAddDays(max, -1)
  const wanted = ymdAddDays(today, PRINT_CODE_DAYS_START)
  const start = wanted < min ? min : wanted > max ? max : wanted
  return { min, max, start }
}

/** A limit as typed: a whole number, or null. */
export function printCodePapers(typed: string | number | null | undefined): number | null {
  const text = typeof typed === 'number' ? String(typed) : (typed ?? '').trim()
  if (!/^\d+$/.test(text)) return null
  const n = Number(text)
  return Number.isSafeInteger(n) ? n : null
}

/**
 * Why a day and a limit cannot make a printed code now, or null. It asks the function's own rule, with the day turned
 * into its end, so the window refuses exactly what the function would and in the same words.
 */
export function printCodeLifeHold(input: { ymd: string; papers: string | number | null | undefined; nowMs: number }): string | null {
  const life = signingCodeLife({ kind: 'print', ends_at: printCodeEndsAt(input.ymd) ?? '', paper_cap: printCodePapers(input.papers) ?? '' }, input.nowMs)
  return life.ok ? null : life.refusal.error
}

/** What the window posts for a printed code's kind and life. Null when the day is no day or the limit no number. */
export function printCodeLifeBody(input: { ymd: string; papers: string | number | null | undefined }): { kind: 'print'; ends_at: string; paper_cap: number } | null {
  const endsAt = printCodeEndsAt(input.ymd)
  const cap = printCodePapers(input.papers)
  return endsAt && cap != null ? { kind: 'print', ends_at: endsAt, paper_cap: cap } : null
}

/** The company day an instant falls on, or '' when it cannot be read. */
function dayOf(iso: string | null | undefined): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return ''
  return calendarYmdInAppTzFromIso(iso)
}

/** A day as a value on a screen: *Dec 30, 2026*. */
export function printCodeDayWords(ymd: string): string {
  return formatWorkDateYmdFriendly(ymd)
}

/** *2 papers*, *1 paper*. */
export function printCodePapersWords(n: number): string {
  return `${n} ${pluralNoun(['paper', 'papers'], n)}`
}

// ── The code, once made ───────────────────────────────────────────────────────────────────────────────────────────────

/** A printed code as the window holds it once it is made. */
export interface MadePrintCode {
  codeId: string
  /** The public page's address with the token. Kept nowhere but here. */
  url: string
  endsAt: string
  paperCap: number
  paperName: string
}

/** The function's answer to `make` as a printed code, or null when it is not one. A window's code is not one. */
export function madePrintCodeOf(json: unknown): MadePrintCode | null {
  const bag = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
  const cap = typeof bag.paper_cap === 'number' && Number.isInteger(bag.paper_cap) ? bag.paper_cap : 0
  const code: MadePrintCode = { codeId: text(bag.code_id), url: text(bag.url), endsAt: text(bag.ends_at), paperCap: cap, paperName: text(bag.document_name) }
  return bag.ok === true && bag.kind === 'print' && code.codeId && code.url && dayOf(code.endsAt) && cap > 0 ? code : null
}

// ── The sheet ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** What the printed sheet says, a line each. */
export interface PrintCodeSheet {
  company: string
  paper: string
  scan: string
  /** *This code works through Wednesday Dec 30, 2026.* */
  through: string
  /** *Questions? Ask Sam Rivers.* Empty when the maker's name is not known. */
  ask: string
}

/**
 * The sheet's words: our company, the paper's name, what to do, the day the code works through and who to ask. It
 * never names the site, a job, a customer, the limit or a count, as the scan's first page never does.
 */
export function printCodeSheet(input: { company: string; paperName: string; endsAt: string; shownBy?: string | null }): PrintCodeSheet {
  const day = dayOf(input.endsAt)
  const who = (input.shownBy ?? '').replace(/\s+/g, ' ').trim()
  return {
    company: input.company.trim(),
    paper: input.paperName.trim(),
    scan: PRINT_CODE_WORDS.scan,
    through: day ? `This code works through ${formatWorkDateYmdWeekdayLongFriendly(day)}.` : '',
    ask: who ? `Questions? Ask ${who}.` : '',
  }
}

/** Under the made code, on the screen: *It works through Dec 30, 2026 and may make 25 papers.* The values are marked. */
export function printCodeMadeWords(code: Pick<MadePrintCode, 'endsAt' | 'paperCap'>): string {
  return `It works through ${val('day', printCodeDayWords(dayOf(code.endsAt)))} and may make ${val('count', printCodePapersWords(code.paperCap))}.`
}

// ── The list ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A code's row as the list reads it. */
export interface PrintCodeRow {
  id: string
  kind: string | null
  shown_by: string
  book_document_id: string
  created_at: string | null
  ends_at: string
  ended_at: string | null
  paper_cap: number
  papers_made: number
  site_development_id: string | null
  site_address_key: string | null
  site_address: string | null
}

/** The columns that read. Never the token's hash. */
export const PRINT_CODE_COLUMNS = 'id, kind, shown_by, book_document_id, created_at, ends_at, ended_at, paper_cap, papers_made, site_development_id, site_address_key, site_address'

/** One line of the list. */
export interface PrintCodeLine {
  id: string
  /** The paper's name, or the words for one that left the library. */
  paper: string
  /** The address, the development's name, or *No site*. */
  site: string
  /** The company day it works through. */
  endsYmd: string
  made: number
  cap: number
  /** It has made every paper it may. */
  full: boolean
  /** The person signed in made it. */
  mine: boolean
  /** Who made it, or '' when the name could not be read. */
  madeBy: string
}

/** A paper that is no longer in the library keeps its line. */
export const PRINT_CODE_PAPER_GONE = 'A paper no longer in the library'
/** A code for no site says so. */
export const PRINT_CODE_NO_SITE = 'No site'
/** A development whose name could not be read. */
const A_DEVELOPMENT = 'A development'

/** True for a printed code that still works: not ended by hand, and its day not over. */
export function printCodeWorks(row: Pick<PrintCodeRow, 'kind' | 'ends_at' | 'ended_at'>, nowMs: number): boolean {
  return row.kind === 'print' && signingCodeState(row, nowMs) === 'live'
}

/** The site a code's row names, as a line says it. */
export function printCodeSiteLabel(row: Pick<PrintCodeRow, 'site_development_id' | 'site_address_key' | 'site_address'>, developments: DevelopmentNames): string {
  if (row.site_development_id) return developments.get(row.site_development_id) ?? A_DEVELOPMENT
  return (row.site_address ?? '').trim() || PRINT_CODE_NO_SITE
}

/**
 * The list: every printed code that still works, soonest to end first, then by its paper's name. With `site` it holds
 * that site's codes alone, matched as a paper's row is matched to its site. Left out, it holds every site's.
 */
export function printCodeLines(
  rows: ReadonlyArray<PrintCodeRow>,
  facts: { nowMs: number; userId: string | null | undefined; papers: ReadonlyMap<string, string>; people: ReadonlyMap<string, string>; developments: DevelopmentNames; site?: PaperSite | null },
): PrintCodeLine[] {
  const found: Array<{ line: PrintCodeLine; endsMs: number }> = []
  for (const row of rows) {
    if (!printCodeWorks(row, facts.nowMs)) continue
    if (facts.site !== undefined && !rowIsForSite(row, facts.site)) continue
    const line: PrintCodeLine = {
      id: row.id,
      paper: facts.papers.get(row.book_document_id) ?? PRINT_CODE_PAPER_GONE,
      site: printCodeSiteLabel(row, facts.developments),
      endsYmd: dayOf(row.ends_at),
      made: Math.max(Math.trunc(Number(row.papers_made)) || 0, 0),
      cap: Math.max(Math.trunc(Number(row.paper_cap)) || 0, 0),
      full: signingCodeIsFull({ kind: 'print', paper_cap: row.paper_cap, papers_made: row.papers_made }),
      mine: !!facts.userId && row.shown_by === facts.userId,
      madeBy: (facts.people.get(row.shown_by) ?? '').trim(),
    }
    found.push({ line, endsMs: Date.parse(row.ends_at) })
  }
  return found.sort((a, b) => a.endsMs - b.endsMs || a.line.paper.localeCompare(b.line.paper) || a.line.id.localeCompare(b.line.id)).map((f) => f.line)
}

/**
 * What a line says under its paper's name, each value marked: the day it works through, papers made of its limit and
 * who made it. *Works through Dec 30, 2026. 3 of 25 papers made. Made by Sam Rivers.*
 */
export function printCodeLineWords(line: PrintCodeLine): string {
  const who = line.mine ? PRINT_CODE_WORDS.mine : line.madeBy
  return [`Works through ${val('day', printCodeDayWords(line.endsYmd))}.`, `${val('count', String(line.made))} of ${val('count', String(line.cap))} ${pluralNoun(['paper', 'papers'], line.cap)} made.`, who ? `Made by ${val('who', who)}.` : ''].filter(Boolean).join(' ')
}

/** What a full line says: nobody else can use the sheet. */
export const PRINT_CODE_FULL_WORDS = 'It has made every paper it may. End it and make a new one for anyone else.'

/**
 * The confirm before a printed code is ended. Its button names the act. Any of the four roles that send a paper may
 * end any printed code (the card's call 28), so the confirm for a code someone else made names its maker first.
 */
export function printCodeEndConfirm(line: Pick<PrintCodeLine, 'paper' | 'site' | 'mine' | 'madeBy'>): { title: string; message: string; confirmLabel: string; danger: true } {
  const whose = !line.mine && line.madeBy ? `${line.madeBy} made this code. ` : ''
  return {
    title: `End the printed code: ${line.paper}`,
    message: `${whose}${line.site === PRINT_CODE_NO_SITE ? 'Every printed sheet of this code stops working.' : `Every printed sheet of this code for ${line.site} stops working.`} Anyone who already typed in keeps their own signing link. It cannot be undone, so take the sheets down.`,
    confirmLabel: 'End the code',
    danger: true,
  }
}

/** *This site already has 2 printed codes that still work.* before another is made. Empty for none. */
export function printCodeAlreadyWords(n: number): string {
  if (n <= 0) return ''
  return `This site already has ${val('count', String(n))} printed ${pluralNoun(['code that still works', 'codes that still work'], n)}.`
}
