import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SheetChangeInsert, SheetChangeRow } from './permitSheet'

const io = vi.hoisted(() => ({ loadSheetChanges: vi.fn(), keepSheetChange: vi.fn(), loadSkimDecks: vi.fn() }))
vi.mock('./permitSheetIo', () => io)

import { TODAYS_SHEET } from './permitBand'
import { ensurePermitSheet, getPermitSheet, keepSheetNumber, resetPermitSheet, subscribePermitSheet, undoSheetChange } from './permitSheetStore'

let n = 0
/** The database's answer to an insert: the row as kept, stamped. */
function kept(insert: SheetChangeInsert): SheetChangeRow {
  n++
  return { id: `c${n}`, key: insert.key, value: insert.value, previous: insert.previous, undoes: insert.undoes, changed_by: 'u1', changed_at: `2026-12-02T10:00:${String(n).padStart(2, '0')}Z` }
}

describe('the sheet as every screen reads it (punch list #464, step 2)', () => {
  beforeEach(() => {
    resetPermitSheet()
    io.loadSheetChanges.mockReset()
    io.keepSheetChange.mockReset()
    io.loadSheetChanges.mockResolvedValue([])
    io.keepSheetChange.mockImplementation(async (insert: SheetChangeInsert) => kept(insert))
  })

  it("is today's rules until the read answers, and reads once for two screens", async () => {
    expect(getPermitSheet()).toEqual({ rows: [], sheet: TODAYS_SHEET, ready: false, failure: null })
    await Promise.all([ensurePermitSheet('u1'), ensurePermitSheet('u1')])
    await ensurePermitSheet('u1')
    expect(io.loadSheetChanges).toHaveBeenCalledTimes(1)
    expect(getPermitSheet().ready).toBe(true)
    await ensurePermitSheet('u1', true)
    expect(io.loadSheetChanges).toHaveBeenCalledTimes(2)
  })

  it('folds what it read, and tells every screen that listens', async () => {
    io.loadSheetChanges.mockResolvedValue([kept({ key: 'acceptable_miles', value: 30, previous: 50, undoes: null })])
    const heard = vi.fn()
    const stop = subscribePermitSheet(heard)
    await ensurePermitSheet('u1')
    expect(getPermitSheet().sheet.acceptableMiles).toBe(30)
    expect(heard).toHaveBeenCalled()
    stop()
  })

  it("keeps today's rules and says why when the read fails, then reads again on the next ask", async () => {
    io.loadSheetChanges.mockRejectedValueOnce(new Error('Could not read the sheet of what we want: the line dropped'))
    await ensurePermitSheet('u1')
    expect(getPermitSheet().sheet).toEqual(TODAYS_SHEET)
    expect(getPermitSheet().failure).toContain('the line dropped')
    expect(getPermitSheet().ready).toBe(false)
    await ensurePermitSheet('u1')
    expect(getPermitSheet()).toEqual(expect.objectContaining({ ready: true, failure: null }))
  })

  it('keeps a number with what it went from, and undoes it with one more row', async () => {
    await ensurePermitSheet('u1')
    const row = await keepSheetNumber('acceptable_miles', 30)
    expect(io.keepSheetChange).toHaveBeenLastCalledWith({ key: 'acceptable_miles', value: 30, previous: 50, undoes: null })
    expect(getPermitSheet().sheet.acceptableMiles).toBe(30)
    expect(getPermitSheet().rows.map((r) => r.id)).toEqual([row.id])

    const back = await undoSheetChange(row)
    expect(io.keepSheetChange).toHaveBeenLastCalledWith({ key: 'acceptable_miles', value: 50, previous: 30, undoes: row.id })
    expect(getPermitSheet().sheet.acceptableMiles).toBe(50)
    expect(getPermitSheet().rows.map((r) => r.id)).toEqual([back?.id, row.id])
  })

  it('leaves the sheet as it was when the database refuses a change', async () => {
    await ensurePermitSheet('u1')
    io.keepSheetChange.mockRejectedValueOnce(new Error('Could not keep the change: this login only reads'))
    await expect(keepSheetNumber('want_miles', 10)).rejects.toThrow('this login only reads')
    expect(getPermitSheet().sheet).toEqual(TODAYS_SHEET)
    expect(getPermitSheet().rows).toEqual([])
  })

  it('forgets one person and reads again for the next', async () => {
    io.loadSheetChanges.mockResolvedValueOnce([kept({ key: 'fresh_days', value: 60, previous: 45, undoes: null })])
    await ensurePermitSheet('u1')
    expect(getPermitSheet().sheet.freshDays).toBe(60)
    await ensurePermitSheet('u2')
    expect(io.loadSheetChanges).toHaveBeenCalledTimes(2)
    expect(getPermitSheet().sheet.freshDays).toBe(45)
  })
})
