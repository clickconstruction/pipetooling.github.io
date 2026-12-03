/**
 * Permits, the sheet a person can change (punch list #464, step 2). `permitBand.ts` reads a permit against
 * a sheet. This file is the sheet as a thing that is kept: the rows of `permit_sheet_changes` folded into
 * one sheet, why a typed number cannot be kept, what a change would move on the skim before it is kept,
 * and the record of who changed what.
 *
 * The table is append-only. The newest row of a key that holds a value the sheet can read is the sheet's
 * value, and a key with no such row reads today's rules. An undo is one more row.
 * Pure: no React, no Supabase.
 */
import { val } from '../valuesInPlace'
import { BANDS, BAND_WORDS, TODAYS_SHEET, permitBand, type BandKey, type FitSheet } from './permitBand'
import type { SkimCard, SkimContext } from './permitSkim'

/** A row of `permit_sheet_changes` as the client reads it. */
export type SheetChangeRow = {
  id: string
  key: string
  value: unknown
  previous: unknown
  undoes: string | null
  changed_by: string | null
  changed_at: string
}

/** The seven numbers a person sets, as the table names them, in the order the sheet lists them. */
export type SheetNumberKey = 'want_usd' | 'want_sq_ft' | 'acceptable_usd' | 'want_miles' | 'acceptable_miles' | 'cold_bids' | 'fresh_days'
export const SHEET_NUMBERS: readonly SheetNumberKey[] = ['want_usd', 'want_sq_ft', 'acceptable_usd', 'want_miles', 'acceptable_miles', 'cold_bids', 'fresh_days']

/** The three lists of kinds of work, and the one Never line the app can read today. */
export type SheetListKey = 'want_kinds' | 'acceptable_kinds' | 'not_fit_kinds'
export const SHEET_LISTS: readonly SheetListKey[] = ['want_kinds', 'acceptable_kinds', 'not_fit_kinds']
export const SHEET_NEVER_FILES_FOR_OTHERS = 'never_files_for_others'

/** The kinds of work the cities' permits name, in lower case as `permitBand` reads them. */
export const SHEET_KINDS: readonly string[] = ['new commercial', 'commercial addition', 'commercial remodel', 'commercial site work']

type NumberField = 'wantUsd' | 'wantSqFt' | 'acceptableUsd' | 'wantMiles' | 'acceptableMiles' | 'coldBids' | 'freshDays'
type NumberMeta = {
  field: NumberField
  /** What a sentence calls it. */
  name: string
  /** A field holds dollars in thousands, so a person types 250 for $250k. */
  scale: number
  /** The highest the field keeps, in the field's own unit. */
  max: number
}

const NUMBER: Record<SheetNumberKey, NumberMeta> = {
  want_usd: { field: 'wantUsd', name: 'the size for We want it', scale: 1000, max: 100_000 },
  want_sq_ft: { field: 'wantSqFt', name: 'the area for We want it', scale: 1, max: 1_000_000 },
  acceptable_usd: { field: 'acceptableUsd', name: 'the size for Acceptable', scale: 1000, max: 100_000 },
  want_miles: { field: 'wantMiles', name: 'the miles for We want it', scale: 1, max: 500 },
  acceptable_miles: { field: 'acceptableMiles', name: 'the miles for Acceptable', scale: 1, max: 500 },
  cold_bids: { field: 'coldBids', name: 'the bids with none won', scale: 1, max: 50 },
  fresh_days: { field: 'freshDays', name: 'the days since it was filed', scale: 1, max: 730 },
}

const LIST_FIELD: Record<SheetListKey, 'wantKinds' | 'acceptableKinds' | 'notFitKinds'> = {
  want_kinds: 'wantKinds',
  acceptable_kinds: 'acceptableKinds',
  not_fit_kinds: 'notFitKinds',
}

export const isSheetNumberKey = (key: string): key is SheetNumberKey => Object.prototype.hasOwnProperty.call(NUMBER, key)
const isSheetListKey = (key: string): key is SheetListKey => Object.prototype.hasOwnProperty.call(LIST_FIELD, key)

/** What a sentence calls one of the seven numbers: *the miles for Acceptable*. */
export const sheetNumberName = (key: SheetNumberKey): string => NUMBER[key].name

/** The value of one of the seven numbers on a sheet, in the sheet's own unit: dollars, square feet, miles, bids, days. */
export const sheetNumber = (sheet: FitSheet, key: SheetNumberKey): number => sheet[NUMBER[key].field]

/** A sheet with one of its seven numbers changed. */
export function withSheetNumber(sheet: FitSheet, key: SheetNumberKey, value: number): FitSheet {
  return { ...sheet, [NUMBER[key].field]: value }
}

/** Dollars as the sheet says them, with nothing rounded away: $250k, $1.25M, $1,255k. */
function sheetMoney(usd: number): string {
  if (usd >= 1_000_000 && usd % 10_000 === 0) return `$${usd / 1_000_000}M`
  if (usd % 1000 === 0) return `$${(usd / 1000).toLocaleString('en-US')}k`
  return `$${usd.toLocaleString('en-US')}`
}

/** One of the seven numbers as the sheet draws it: $250k, 5,000, 15. The unit's word is the screen's. */
export function sheetNumberWords(key: SheetNumberKey, value: number): string {
  return NUMBER[key].scale === 1000 ? sheetMoney(value) : value.toLocaleString('en-US')
}

/** What the field of a number opens on, and the highest it keeps: dollars are typed in thousands. */
export function sheetField(sheet: FitSheet, key: SheetNumberKey): { value: string; max: string; prefix: string; suffix: string } {
  const meta = NUMBER[key]
  return { value: String(sheetNumber(sheet, key) / meta.scale), max: String(meta.max), prefix: meta.scale === 1000 ? '$' : '', suffix: meta.scale === 1000 ? 'k' : '' }
}

/** What a person typed in a number's field, as the sheet's own unit. Null when it is not a number. */
export function sheetNumberFromField(key: SheetNumberKey, draft: string): number | null {
  const typed = Number(draft.trim().replace(/,/g, ''))
  if (draft.trim() === '' || !Number.isFinite(typed)) return null
  return typed * NUMBER[key].scale
}

/** A value the sheet can read for a number: a whole number above zero and within the field's reach. */
function readableNumber(key: SheetNumberKey, value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= NUMBER[key].max * NUMBER[key].scale
}

function readableKinds(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  const kinds: string[] = []
  for (const k of value) {
    if (typeof k !== 'string' || !SHEET_KINDS.includes(k)) return null
    if (!kinds.includes(k)) kinds.push(k)
  }
  return kinds
}

/** Can the sheet read this value for this key? A row it cannot read is left out, as if nobody had written it. */
export function sheetCanRead(key: string, value: unknown): boolean {
  if (isSheetNumberKey(key)) return readableNumber(key, value)
  if (isSheetListKey(key)) return readableKinds(value) != null
  if (key === SHEET_NEVER_FILES_FOR_OTHERS) return typeof value === 'boolean'
  return false
}

/** Newest first, and the same order every time for two rows kept in one moment. */
function newestFirst(a: SheetChangeRow, b: SheetChangeRow): number {
  return a.changed_at === b.changed_at ? (a.id < b.id ? 1 : -1) : a.changed_at < b.changed_at ? 1 : -1
}

/** The newest row the sheet can read, a key. */
export function newestSheetRows(rows: readonly SheetChangeRow[]): Map<string, SheetChangeRow> {
  const out = new Map<string, SheetChangeRow>()
  for (const row of [...rows].sort(newestFirst)) if (!out.has(row.key) && sheetCanRead(row.key, row.value)) out.set(row.key, row)
  return out
}

/**
 * The sheet as it stands: today's rules with the newest kept value of each key laid over them. Two people
 * who each keep a number in the same moment can leave a line upside down, We want it starting under
 * Acceptable. Such a line reads today's rules for both of its numbers until one of them is kept again.
 */
export function sheetFromChanges(rows: readonly SheetChangeRow[], base: FitSheet = TODAYS_SHEET): FitSheet {
  let sheet: FitSheet = { ...base }
  for (const [key, row] of newestSheetRows(rows)) {
    if (isSheetNumberKey(key)) sheet = withSheetNumber(sheet, key, row.value as number)
    else if (isSheetListKey(key)) sheet = { ...sheet, [LIST_FIELD[key]]: readableKinds(row.value) ?? [] }
    else if (key === SHEET_NEVER_FILES_FOR_OTHERS) sheet = { ...sheet, neverFilesForOthers: row.value as boolean }
  }
  if (sheet.wantUsd <= sheet.acceptableUsd) sheet = { ...sheet, wantUsd: base.wantUsd, acceptableUsd: base.acceptableUsd }
  if (sheet.wantMiles >= sheet.acceptableMiles) sheet = { ...sheet, wantMiles: base.wantMiles, acceptableMiles: base.acceptableMiles }
  return sheet
}

/**
 * Why a number cannot be kept on this sheet, or null when it can. `value` is in the sheet's own unit.
 * A line never leaves a gap between two bands, so a person sets two numbers a line and the third follows.
 */
export function sheetRefusal(sheet: FitSheet, key: SheetNumberKey, value: number): string | null {
  if (!(value > 0)) return 'Type a number above zero.'
  if (!Number.isInteger(value)) return 'Type a whole number.'
  const top = NUMBER[key].max * NUMBER[key].scale
  if (value > top) return `Type a number up to ${sheetNumberWords(key, top)}.`
  if (key === 'want_usd' && value <= sheet.acceptableUsd) return `We want it must start above Acceptable, which starts at ${sheetMoney(sheet.acceptableUsd)}.`
  if (key === 'acceptable_usd' && value >= sheet.wantUsd) return `Acceptable must start below We want it, which starts at ${sheetMoney(sheet.wantUsd)}.`
  if (key === 'want_miles' && value >= sheet.acceptableMiles) return `We want it must end nearer than Acceptable, which ends at ${sheet.acceptableMiles} miles.`
  if (key === 'acceptable_miles' && value <= sheet.wantMiles) return `Acceptable must reach farther than We want it, which ends at ${sheet.wantMiles} miles.`
  return null
}

/** One city's deck with the context it was scored in. A city scores its miles or it does not, so each brings its own. */
export type SheetDeck = { cards: readonly SkimCard[]; ctx: SkimContext }

/** Permits that would change band, from one band to another. */
export type SheetMove = { from: BandKey; to: BandKey; count: number }

/** What a changed sheet would move on the skim as it stands: every permit read against both sheets. Best band first. */
export function sheetMoves(decks: readonly SheetDeck[], before: FitSheet, after: FitSheet): SheetMove[] {
  const counts = new Map<string, number>()
  for (const { cards, ctx } of decks) {
    for (const card of cards) {
      const from = permitBand(card, ctx, before).band
      const to = permitBand(card, ctx, after).band
      if (from !== to) counts.set(`${from}>${to}`, (counts.get(`${from}>${to}`) ?? 0) + 1)
    }
  }
  const moves: SheetMove[] = []
  for (const from of BANDS) for (const to of BANDS) {
    const count = counts.get(`${from}>${to}`)
    if (count) moves.push({ from, to, count })
  }
  return moves
}

const permitsWords = (n: number): string => `${n.toLocaleString('en-US')} ${n === 1 ? 'permit' : 'permits'}`

/** *5 permits on the skim today would move from Acceptable to Likely not a fit.* One sentence a move. Values marked. */
export function sheetMoveWords(moves: readonly SheetMove[]): string {
  if (moves.length === 0) return 'No permit on the skim today would move.'
  return moves
    .map((m) => `${val('count', permitsWords(m.count))} on the skim today would move from ${val('band', BAND_WORDS[m.from])} to ${val('band', BAND_WORDS[m.to])}.`)
    .join(' ')
}

/** The same count once the change is kept: *5 permits on the skim moved from Acceptable to Likely not a fit.* */
export function sheetMovedWords(moves: readonly SheetMove[]): string {
  if (moves.length === 0) return 'No permit on the skim moved.'
  return moves
    .map((m) => `${val('count', permitsWords(m.count))} on the skim moved from ${val('band', BAND_WORDS[m.from])} to ${val('band', BAND_WORDS[m.to])}.`)
    .join(' ')
}

/** The line a person reads before Keep: what the number would change from and to, and what that moves. `moves` null leaves the count out, while the skim is still being read. */
export function sheetPreviewWords(sheet: FitSheet, key: SheetNumberKey, value: number, moves: readonly SheetMove[] | null): string {
  const change = `Keep would change ${NUMBER[key].name} from ${val('was', sheetNumberWords(key, sheetNumber(sheet, key)))} to ${val('now', sheetNumberWords(key, value))}.`
  return moves ? `${change} ${sheetMoveWords(moves)}` : change
}

/** What a field says while it holds the number it opened on. */
export const SHEET_SAME_WORDS = 'Type a new number. Nothing moves until you press Keep.'

/** A kind of work as a line of the sheet says it. */
const KIND_NOUN: Record<string, string> = {
  'new commercial': 'a new commercial building',
  'commercial addition': 'an addition',
  'commercial remodel': 'a remodel',
  'commercial site work': 'site work alone',
}

/** The kinds of work in one band, as a line of the sheet: *An addition or a remodel*. Null when the band names none. */
export function sheetKindsWords(kinds: readonly string[]): string | null {
  const words = kinds.map((k) => KIND_NOUN[k]).filter((w): w is string => w != null)
  if (words.length === 0) return null
  const line = words.length === 1 ? words[0]! : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`
  return line.charAt(0).toUpperCase() + line.slice(1)
}

/** What is written for a kept number: the key, the value, and the value it stood at. */
export type SheetChangeInsert = { key: string; value: unknown; previous: unknown; undoes: string | null }

export function sheetNumberInsert(sheet: FitSheet, key: SheetNumberKey, value: number): SheetChangeInsert {
  return { key, value, previous: sheetNumber(sheet, key), undoes: null }
}

/** Today's rule for a key, as the table would hold it. Null for a key the sheet does not read. */
function todaysValue(key: string): unknown {
  if (isSheetNumberKey(key)) return sheetNumber(TODAYS_SHEET, key)
  if (isSheetListKey(key)) return [...TODAYS_SHEET[LIST_FIELD[key]]]
  if (key === SHEET_NEVER_FILES_FOR_OTHERS) return TODAYS_SHEET.neverFilesForOthers
  return null
}

/**
 * The row that undoes a kept change: it puts back the value the change went from, and names the change.
 * A change that did not say what it went from goes back to today's rule. Null when the sheet could not
 * read what it would put back.
 */
export function sheetUndoInsert(row: SheetChangeRow): SheetChangeInsert | null {
  const back = row.previous ?? todaysValue(row.key)
  if (!sheetCanRead(row.key, back)) return null
  return { key: row.key, value: back, previous: row.value, undoes: row.id }
}

/** One line of the record of changes. */
export type SheetRecordLine = {
  id: string
  /** *The miles for Acceptable went from 50 to 30.* Values marked. */
  words: string
  by: string | null
  at: string
  /** This row is itself an undo. */
  isUndo: boolean
  /** A later row undid this one. */
  undone: boolean
  /** It is the value the sheet reads now, so an undo of it changes the sheet. */
  standing: boolean
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

function valueWords(key: string, value: unknown): string | null {
  if (!sheetCanRead(key, value)) return null
  if (isSheetNumberKey(key)) return sheetNumberWords(key, value as number)
  if (isSheetListKey(key)) return (value as string[]).length > 0 ? (value as string[]).join(', ') : 'nothing'
  return value === true ? 'on' : 'off'
}

const LIST_NAME: Record<SheetListKey, string> = {
  want_kinds: 'the kinds of work for We want it',
  acceptable_kinds: 'the kinds of work for Acceptable',
  not_fit_kinds: 'the kinds of work for Likely not a fit',
}

function keyName(key: string): string | null {
  if (isSheetNumberKey(key)) return NUMBER[key].name
  if (isSheetListKey(key)) return LIST_NAME[key]
  if (key === SHEET_NEVER_FILES_FOR_OTHERS) return 'the Never line for a name that only files permits for others'
  return null
}

/** What one kept change did, in a sentence: *The miles for Acceptable went from 50 to 30.* Null for a row the sheet cannot read. */
export function sheetChangeWords(row: Pick<SheetChangeRow, 'key' | 'value' | 'previous' | 'undoes'>): string | null {
  const name = keyName(row.key)
  const now = valueWords(row.key, row.value)
  if (!name || now == null) return null
  const was = valueWords(row.key, row.previous)
  if (was == null) return `${capital(name)} was set to ${val('now', now)}.`
  return `${capital(name)} went ${row.undoes ? 'back ' : ''}from ${val('was', was)} to ${val('now', now)}.`
}

/** The record of changes, newest first: every row the sheet can read, who kept it, and whether it still stands. */
export function sheetRecord(rows: readonly SheetChangeRow[]): SheetRecordLine[] {
  const undone = new Set(rows.map((r) => r.undoes).filter((id): id is string => id != null))
  const standing = new Set([...newestSheetRows(rows).values()].map((r) => r.id))
  const lines: SheetRecordLine[] = []
  for (const row of [...rows].sort(newestFirst)) {
    const words = sheetChangeWords(row)
    if (words == null) continue
    lines.push({ id: row.id, words, by: row.changed_by, at: row.changed_at, isUndo: row.undoes != null, undone: undone.has(row.id), standing: standing.has(row.id) })
  }
  return lines
}
