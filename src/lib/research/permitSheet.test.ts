import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import type { ContactHistory, ResearchPermitRow } from './permitResearch'
import { skimDeck, type SkimContext } from './permitSkim'
import { TODAYS_SHEET, type FitSheet } from './permitBand'
import {
  SHEET_NUMBERS,
  newestSheetRows,
  sheetCanRead,
  sheetChangeWords,
  sheetField,
  sheetFromChanges,
  sheetKindBand,
  sheetKindInserts,
  sheetKindMovedWords,
  sheetKindPreviewWords,
  sheetKindRefusal,
  sheetKindsOf,
  sheetKindsWords,
  sheetNeverInsert,
  sheetNeverPreviewWords,
  withSheetKind,
  withSheetNever,
  sheetMovedWords,
  sheetMoveWords,
  sheetMoves,
  sheetNumber,
  sheetNumberFromField,
  sheetNumberInsert,
  sheetNumberName,
  sheetNumberWords,
  sheetPreviewWords,
  sheetRecord,
  sheetRefusal,
  sheetUndoInsert,
  withSheetNumber,
  type SheetChangeRow,
} from './permitSheet'

// Every name, street and number here is made up.
function row(over: Partial<ResearchPermitRow> = {}): ResearchPermitRow {
  return {
    id: 'p1',
    city: 'San Antonio',
    source: 'sa-applied',
    permit_number: 'COM-PRJ-APP26-00000001',
    permit_type: 'Commercial Project Application',
    stage: 'applied',
    residential: false,
    work_type: 'New commercial',
    project_name: null,
    address: '100 SAMPLE ST',
    zip: '78245',
    lat: 29.5,
    lng: -98.6,
    submitted_on: '2026-11-06',
    issued_on: null,
    filed_on: '2026-11-06',
    declared_value: 2_100_000,
    area_sf: 18_400,
    contact: 'Ridgeway Builders',
    plumber: null,
    plumber_permit_on: null,
    verdict: null,
    verdict_reason: null,
    verdict_look_again_on: null,
    verdict_prospect_id: null,
    verdict_by: null,
    verdict_by_name: null,
    verdict_at: null,
    ...over,
  }
}

const won: ContactHistory = { key: 'ridgewaybuilders', bids: 5, won: 3, last_bid_on: '2026-06-01', on_deck: false }
const ctx: SkimContext = { todayYmd: '2026-11-10', office: { lat: 29.42, lng: -98.49 }, history: new Map([[won.key, won]]) }

let n = 0
function change(key: string, value: unknown, over: Partial<SheetChangeRow> = {}): SheetChangeRow {
  n++
  return { id: `c${n}`, key, value, previous: null, undoes: null, changed_by: 'u1', changed_at: `2026-12-02T10:00:${String(n).padStart(2, '0')}Z`, ...over }
}

describe('the sheet as it is kept (punch list #464, step 2)', () => {
  it("reads today's rules from an empty table, so the first fill is the constant", () => {
    expect(sheetFromChanges([])).toEqual(TODAYS_SHEET)
    expect(SHEET_NUMBERS.map((k) => sheetNumber(TODAYS_SHEET, k))).toEqual([250_000, 5000, 25_000, 15, 50, 3, 45])
  })

  it('lays the newest kept value of each key over the rules, whatever order the rows come in', () => {
    const rows = [change('acceptable_miles', 30), change('acceptable_miles', 40), change('fresh_days', 60)]
    const sheet = sheetFromChanges([rows[1]!, rows[2]!, rows[0]!])
    expect(sheet.acceptableMiles).toBe(40)
    expect(sheet.freshDays).toBe(60)
    expect(sheet.wantMiles).toBe(TODAYS_SHEET.wantMiles)
    expect(newestSheetRows(rows).get('acceptable_miles')?.id).toBe(rows[1]!.id)
  })

  it('leaves out a row it cannot read, as if nobody had written it', () => {
    const good = change('want_miles', 10)
    const sheet = sheetFromChanges([good, change('want_miles', -4), change('want_miles', 'ten'), change('want_miles', 2.5), change('a_line_from_tomorrow', 7)])
    expect(sheet.wantMiles).toBe(10)
    expect(sheetCanRead('want_miles', 9_999)).toBe(false)
    expect(sheetCanRead('a_line_from_tomorrow', 7)).toBe(false)
  })

  it('reads the lists of kinds and the Never line', () => {
    const sheet = sheetFromChanges([
      change('acceptable_kinds', ['commercial remodel']),
      change('not_fit_kinds', ['commercial site work', 'commercial addition', 'commercial addition']),
      change('want_kinds', ['a kind no city writes']),
      change('never_files_for_others', false),
    ])
    expect(sheet.acceptableKinds).toEqual(['commercial remodel'])
    expect(sheet.notFitKinds).toEqual(['commercial site work', 'commercial addition'])
    expect(sheet.wantKinds).toEqual(TODAYS_SHEET.wantKinds)
    expect(sheet.neverFilesForOthers).toBe(false)
  })

  it("reads today's rules for a line two people left upside down", () => {
    const sheet = sheetFromChanges([change('want_usd', 20_000), change('want_miles', 80), change('fresh_days', 30)])
    expect([sheet.wantUsd, sheet.acceptableUsd]).toEqual([TODAYS_SHEET.wantUsd, TODAYS_SHEET.acceptableUsd])
    expect([sheet.wantMiles, sheet.acceptableMiles]).toEqual([TODAYS_SHEET.wantMiles, TODAYS_SHEET.acceptableMiles])
    expect(sheet.freshDays).toBe(30)
  })

  it('says a number as the sheet draws it, and opens its field in the unit a person types', () => {
    expect(sheetNumberWords('want_usd', 250_000)).toBe('$250k')
    expect(sheetNumberWords('want_usd', 1_250_000)).toBe('$1.25M')
    expect(sheetNumberWords('want_usd', 1_255_000)).toBe('$1,255k')
    expect(sheetNumberWords('want_sq_ft', 5000)).toBe('5,000')
    expect(sheetField(TODAYS_SHEET, 'want_usd')).toEqual({ value: '250', max: '100000', prefix: '$', suffix: 'k' })
    expect(sheetField(TODAYS_SHEET, 'acceptable_miles')).toEqual({ value: '50', max: '500', prefix: '', suffix: '' })
    expect(sheetNumberFromField('want_usd', ' 300 ')).toBe(300_000)
    expect(sheetNumberFromField('want_sq_ft', '6,000')).toBe(6000)
    expect(sheetNumberFromField('want_miles', '')).toBeNull()
    expect(sheetNumberFromField('want_miles', 'far')).toBeNull()
    expect(sheetNumberName('cold_bids')).toBe('the bids with none won')
  })

  it('refuses a number that makes no sense, in words, and never leaves a gap between two bands', () => {
    const s = TODAYS_SHEET
    expect(sheetRefusal(s, 'want_miles', 0)).toBe('Type a number above zero.')
    expect(sheetRefusal(s, 'cold_bids', 2.5)).toBe('Type a whole number.')
    expect(sheetRefusal(s, 'want_miles', 501)).toBe('Type a number up to 500.')
    expect(sheetRefusal(s, 'want_usd', 25_000)).toBe('We want it must start above Acceptable, which starts at $25k.')
    expect(sheetRefusal(s, 'acceptable_usd', 250_000)).toBe('Acceptable must start below We want it, which starts at $250k.')
    expect(sheetRefusal(s, 'want_miles', 50)).toBe('We want it must end nearer than Acceptable, which ends at 50 miles.')
    expect(sheetRefusal(s, 'acceptable_miles', 15)).toBe('Acceptable must reach farther than We want it, which ends at 15 miles.')
    expect(sheetRefusal(s, 'acceptable_miles', 30)).toBeNull()
    // Every number the sheet opens on can be kept on it.
    for (const k of SHEET_NUMBERS) expect(sheetRefusal(s, k, sheetNumber(s, k))).toBeNull()
  })

  it('counts what a change would move, from the deck as it stands, before it is kept', () => {
    const rows = [
      row({ id: 'near' }),
      // About 44 miles out: Acceptable today, and Likely not a fit once Acceptable ends at 20.
      row({ id: 'mid', lat: 29.75, lng: -98.9 }),
      row({ id: 'mid2', lat: 29.76, lng: -98.9, address: '200 SAMPLE ST' }),
      row({ id: 'far', lat: 30.4, lng: -97.7 }),
    ]
    const decks = [{ cards: skimDeck(rows, ctx, 25_000), ctx }]
    const after = withSheetNumber(TODAYS_SHEET, 'acceptable_miles', 20)
    const moves = sheetMoves(decks, TODAYS_SHEET, after)
    expect(moves).toEqual([{ from: 'acceptable', to: 'not_fit', count: 2 }])
    expect(plainSentence(sheetPreviewWords(TODAYS_SHEET, 'acceptable_miles', 20, moves))).toBe(
      'Keep would change the miles for Acceptable from 50 to 20. 2 permits on the skim today would move from Acceptable to Likely not a fit.',
    )
    expect(plainSentence(sheetMovedWords(moves))).toBe('2 permits on the skim moved from Acceptable to Likely not a fit.')
    // A wider We want it moves them the other way, and one permit is one permit.
    const wide = sheetMoves(decks, TODAYS_SHEET, withSheetNumber(TODAYS_SHEET, 'want_miles', 45))
    expect(wide).toEqual([{ from: 'acceptable', to: 'want', count: 2 }])
    expect(plainSentence(sheetMoveWords([{ from: 'want', to: 'acceptable', count: 1 }]))).toBe('1 permit on the skim today would move from We want it to Acceptable.')
    // The same sheet moves nothing, and so does a city that keeps its miles off the band.
    expect(sheetMoveWords(sheetMoves(decks, TODAYS_SHEET, TODAYS_SHEET))).toBe('No permit on the skim today would move.')
    const off: SkimContext = { ...ctx, scoreMiles: false }
    expect(sheetMoves([{ cards: skimDeck(rows, off, 25_000), ctx: off }], TODAYS_SHEET, after)).toEqual([])
    expect(sheetMovedWords([])).toBe('No permit on the skim moved.')
    // While the skim is still being read the line says the change and leaves the count out.
    expect(plainSentence(sheetPreviewWords(TODAYS_SHEET, 'want_usd', 300_000, null))).toBe('Keep would change the size for We want it from $250k to $300k.')
  })

  it('says the kinds of work of a band as a line of the sheet', () => {
    expect(sheetKindsWords(TODAYS_SHEET.wantKinds)).toBe('A new commercial building')
    expect(sheetKindsWords(TODAYS_SHEET.acceptableKinds)).toBe('An addition or a remodel')
    expect(sheetKindsWords(TODAYS_SHEET.notFitKinds)).toBe('Site work alone')
    expect(sheetKindsWords([])).toBeNull()
  })

  it('moves a kind of work to another band as one row a list that changes (the picks)', () => {
    expect(sheetKindBand(TODAYS_SHEET, 'commercial remodel')).toBe('acceptable')
    expect(sheetKindsOf(TODAYS_SHEET, 'acceptable')).toEqual(['commercial addition', 'commercial remodel'])
    const after = withSheetKind(TODAYS_SHEET, 'commercial remodel', 'not_fit')
    expect(sheetKindsOf(after, 'acceptable')).toEqual(['commercial addition'])
    expect(sheetKindsOf(after, 'not_fit')).toEqual(['commercial remodel', 'commercial site work'])
    expect(sheetKindInserts(TODAYS_SHEET, 'commercial remodel', 'not_fit')).toEqual([
      { key: 'acceptable_kinds', value: ['commercial addition'], previous: ['commercial addition', 'commercial remodel'], undoes: null },
      { key: 'not_fit_kinds', value: ['commercial site work', 'commercial remodel'], previous: ['commercial site work'], undoes: null },
    ])
    // A move to the band it is in writes nothing.
    expect(sheetKindInserts(TODAYS_SHEET, 'commercial remodel', 'acceptable')).toEqual([])
    expect(plainSentence(sheetKindPreviewWords(TODAYS_SHEET, 'commercial remodel', 'not_fit', null))).toBe('Keep would move a remodel from Acceptable to Likely not a fit.')
    expect(plainSentence(sheetKindMovedWords('commercial remodel', 'acceptable', 'not_fit'))).toBe('A remodel moved from Acceptable to Likely not a fit.')
  })

  it('reads a kind two lists name as the better band, and puts it in one list when it is moved', () => {
    // Two people each kept a list in the same moment, or one undid half of a move from the record.
    const both: FitSheet = { ...TODAYS_SHEET, wantKinds: ['new commercial', 'commercial remodel'] }
    expect(sheetKindBand(both, 'commercial remodel')).toBe('want')
    expect(sheetKindsOf(both, 'acceptable')).toEqual(['commercial addition'])
    expect(sheetKindInserts(both, 'commercial remodel', 'acceptable').map((i) => i.key)).toEqual(['want_kinds'])
    const none: FitSheet = { ...TODAYS_SHEET, notFitKinds: [] }
    expect(sheetKindBand(none, 'commercial site work')).toBeNull()
    expect(sheetKindsOf(none, null)).toEqual(['commercial site work'])
    expect(plainSentence(sheetKindPreviewWords(none, 'commercial site work', 'not_fit', null))).toBe('Keep would move site work alone from no band to Likely not a fit.')
  })

  it('refuses to leave We want it with no kind of work', () => {
    expect(sheetKindRefusal(TODAYS_SHEET, 'new commercial', 'acceptable')).toBe('We want it must name a kind of work. Move another kind there first.')
    expect(sheetKindRefusal(TODAYS_SHEET, 'new commercial', 'want')).toBeNull()
    expect(sheetKindRefusal(TODAYS_SHEET, 'commercial remodel', 'not_fit')).toBeNull()
    expect(sheetKindRefusal(withSheetKind(TODAYS_SHEET, 'commercial remodel', 'want'), 'new commercial', 'acceptable')).toBeNull()
    expect(sheetKindRefusal(TODAYS_SHEET, 'a kind no city writes', 'want')).toBe('The sheet does not read that kind of work.')
  })

  it('switches the Never line, and says what the switch does', () => {
    expect(sheetNeverInsert(TODAYS_SHEET, false)).toEqual({ key: 'never_files_for_others', value: false, previous: true, undoes: null })
    expect(withSheetNever(TODAYS_SHEET, false).neverFilesForOthers).toBe(false)
    expect(sheetNeverPreviewWords(false, null)).toBe('Keep would read a name that only files permits for others like any other.')
    expect(sheetNeverPreviewWords(true, [])).toBe('Keep would put a name that only files permits for others in the last band. No permit on the skim today would move.')
  })

  it('writes a kept number with what it went from, and an undo as one more row', () => {
    expect(sheetNumberInsert(TODAYS_SHEET, 'acceptable_miles', 30)).toEqual({ key: 'acceptable_miles', value: 30, previous: 50, undoes: null })
    const kept = change('acceptable_miles', 30, { previous: 50 })
    expect(sheetUndoInsert(kept)).toEqual({ key: 'acceptable_miles', value: 50, previous: 30, undoes: kept.id })
    // A change that did not say what it went from goes back to today's rule.
    expect(sheetUndoInsert(change('fresh_days', 60))).toEqual(expect.objectContaining({ key: 'fresh_days', value: 45, previous: 60 }))
    expect(sheetUndoInsert(change('a_line_from_tomorrow', 7))).toBeNull()
  })

  it('keeps the record of who changed what, newest first, and says what still stands', () => {
    const first = change('acceptable_miles', 30, { previous: 50, changed_by: 'u1' })
    const undo = { ...change('acceptable_miles', 50, { previous: 30, changed_by: 'u2' }), undoes: first.id }
    const other = change('want_usd', 300_000, { previous: 250_000, changed_by: 'u1' })
    const unread = change('a_line_from_tomorrow', 7)
    const record = sheetRecord([first, undo, other, unread])
    expect(record.map((l) => plainSentence(l.words))).toEqual([
      'The size for We want it went from $250k to $300k.',
      'The miles for Acceptable went back from 30 to 50.',
      'The miles for Acceptable went from 50 to 30.',
    ])
    expect(record.map((l) => [l.by, l.isUndo, l.undone, l.standing])).toEqual([
      ['u1', false, false, true],
      ['u2', true, false, true],
      ['u1', false, true, false],
    ])
    expect(sheetFromChanges([first, undo, other]).acceptableMiles).toBe(50)
    expect(plainSentence(sheetChangeWords(change('cold_bids', 4)) ?? '')).toBe('The bids with none won was set to 4.')
    expect(plainSentence(sheetChangeWords(change('never_files_for_others', false, { previous: true })) ?? '')).toBe(
      'The Never line for a name that only files permits for others went from on to off.',
    )
    expect(sheetChangeWords(unread)).toBeNull()
  })
})
