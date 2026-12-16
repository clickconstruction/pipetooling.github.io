/**
 * Permits, the sheet as every screen reads it (punch list #464, step 2): one read of
 * `permit_sheet_changes` shared by the skim, the sheet's own panel and the Overview, so a number kept
 * on one is the number the others read. Until the read answers, and whenever it fails, the sheet is
 * today's rules, so nothing a person sees waits on it.
 */
import { formatErrorMessage } from '../../utils/errorHandling'
import { TODAYS_SHEET, type FitSheet } from './permitBand'
import { sheetFromChanges, sheetKindInserts, sheetNeverInsert, sheetNumberInsert, sheetUndoInsert, type SheetChangeRow, type SheetNumberKey } from './permitSheet'
import type { BandKey } from './permitBand'
import { keepSheetChange, keepSheetChanges, loadSheetChanges } from './permitSheetIo'

export type PermitSheetSnapshot = {
  /** Every change kept, newest first. */
  rows: readonly SheetChangeRow[]
  /** The sheet as it stands. Today's rules until the read answers. */
  sheet: FitSheet
  /** The read has answered once for this person. */
  ready: boolean
  /** Why the last read failed, in words. The sheet then stays as it was. */
  failure: string | null
}

const empty = (): PermitSheetSnapshot => ({ rows: [], sheet: TODAYS_SHEET, ready: false, failure: null })

let snapshot = empty()
let owner: string | null = null
let reading: Promise<void> | null = null
let run = 0
const listeners = new Set<() => void>()

function set(next: PermitSheetSnapshot): void {
  snapshot = next
  for (const listener of listeners) listener()
}

export function subscribePermitSheet(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getPermitSheet = (): PermitSheetSnapshot => snapshot

/** Forget what was read: a test, or another person signing in on this browser. */
export function resetPermitSheet(): void {
  run++
  reading = null
  owner = null
  set(empty())
}

/** Read the sheet for this person. Never twice at once. `again` reads it once more when it is already held. */
export function ensurePermitSheet(userId: string, again = false): Promise<void> {
  if (owner !== userId) {
    resetPermitSheet()
    owner = userId
  }
  if (reading) return reading
  if (snapshot.ready && !again) return Promise.resolve()
  const mine = ++run
  reading = (async () => {
    try {
      const rows = await loadSheetChanges()
      if (run !== mine) return
      set({ rows, sheet: sheetFromChanges(rows), ready: true, failure: null })
    } catch (e) {
      if (run !== mine) return
      set({ ...snapshot, failure: formatErrorMessage(e) })
    } finally {
      if (run === mine) reading = null
    }
  })()
  return reading
}

/** A kept row laid on what is held, newest first, and the sheet folded again. */
function lay(row: SheetChangeRow): void {
  const rows = [row, ...snapshot.rows.filter((r) => r.id !== row.id)]
  set({ ...snapshot, rows, sheet: sheetFromChanges(rows), ready: true })
}

/** Keep one of the sheet's numbers. Throws with the reason when the database refuses. */
export async function keepSheetNumber(key: SheetNumberKey, value: number): Promise<SheetChangeRow> {
  const row = await keepSheetChange(sheetNumberInsert(snapshot.sheet, key, value))
  lay(row)
  return row
}

/** Several kept rows laid on what is held as one change of the sheet, so no screen draws the sheet between them. */
function layAll(kept: readonly SheetChangeRow[]): void {
  if (kept.length === 0) return
  const ids = new Set(kept.map((r) => r.id))
  const rows = [...[...kept].reverse(), ...snapshot.rows.filter((r) => !ids.has(r.id))]
  set({ ...snapshot, rows, sheet: sheetFromChanges(rows), ready: true })
}

/** Move a kind of work to a band: one row for each list that changes, kept as one write. Throws with the reason when the database refuses. */
export async function keepSheetKind(kind: string, band: BandKey): Promise<SheetChangeRow[]> {
  const rows = await keepSheetChanges(sheetKindInserts(snapshot.sheet, kind, band))
  layAll(rows)
  return rows
}

/** Switch the Never line for a name that only files permits for others. */
export async function keepSheetNever(on: boolean): Promise<SheetChangeRow> {
  const row = await keepSheetChange(sheetNeverInsert(snapshot.sheet, on))
  lay(row)
  return row
}

/** Undo several rows kept as one change: one more row each, kept as one write. Rows the sheet could not put back are left out. */
export async function undoSheetChanges(changes: readonly SheetChangeRow[]): Promise<SheetChangeRow[]> {
  const inserts = changes.map(sheetUndoInsert).filter((i): i is NonNullable<typeof i> => i != null)
  const rows = await keepSheetChanges(inserts)
  layAll(rows)
  return rows
}

/** Undo a kept change: one more row that puts back what it went from. Null when there is nothing the sheet could put back. */
export async function undoSheetChange(change: SheetChangeRow): Promise<SheetChangeRow | null> {
  const insert = sheetUndoInsert(change)
  if (!insert) return null
  const row = await keepSheetChange(insert)
  lay(row)
  return row
}
