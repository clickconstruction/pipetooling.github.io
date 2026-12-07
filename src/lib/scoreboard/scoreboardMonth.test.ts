import { describe, expect, it } from 'vitest'
import {
  OUR_SCORE_KEY,
  SCOREBOARD_ISSUER_KEY,
  SCOREBOARD_OUR_NAMES_KEY,
  monthOf,
  ourKeysFromSettings,
  plumberKey,
  scoreboardMonthRow,
  scoreboardMonthSince,
} from '../../../supabase/functions/_shared/scoreboardMonth'
import { APP_SETTINGS_KEY_PHYSICAL_INVOICE_ISSUER_V1 } from '../appSettingsKeys'
import { parsePhysicalInvoiceIssuerStoredJson } from '../physicalInvoiceIssuer'
import { OUR_NAMES_SETTINGS_KEY, ourNameKeys, parseOurNames, storeOurNames } from '../research/ourNames'
import { SCORE_OPENS_ON, scoreSince, scoreboard } from './scoreboard'
import { parseScoreboardDoc, scorePermitsOf } from './scoreboardRead'

// Every company, count and place here is made up.
const TODAY = '2026-12-07'

/** The page's own count of the view it opens on: every permit, twelve months, all five cities. */
function pageCount(raw: unknown, ourKeys: ReadonlySet<string>, todayYmd: string) {
  const board = scoreboard(scorePermitsOf(parseScoreboardDoc(raw)).permits, { ourKeys, todayYmd, ...SCORE_OPENS_ON })
  return {
    place: board.ours?.place ?? null,
    plumbers: board.lines.length,
    our_count: board.ours?.count ?? 0,
    total: board.total,
    places: Object.fromEntries(board.lines.map((l) => [l.key, l.place])),
  }
}

const RAW = {
  permits: [
    ['San Antonio', 'Marlow Mechanical', 'Plumbing General Permit', '2026-11-10', false, 40],
    ['San Antonio', 'Marlow Mechanical, LLC', 'Plumbing General Permit', '2026-10-02', false, 2],
    ['San Antonio', 'Alder Creek Plumbing', 'Plumbing General Permit', '2026-11-12', false, 30],
    ['Austin', 'ALDER CREEK PLUMBING INC', 'Plumbing Permit', '2026-11-20', false, 7],
    ['Austin', 'Juniper Pipe Co', 'Plumbing Permit', '2026-01-05', false, 37],
    ['Austin', 'Kestrel Plumbing', 'Plumbing', '2026-06-05', false, 37],
    ['New Braunfels', 'Wren & Daly', 'Commercial Plumbing', '2026-03-01', false, 12],
    ['Seguin', 'Sutter Brothers', '', '2026-03-01', false, 1],
    ['San Marcos', 'Quarry Street Plumbing', null, '2026-03-02', false, 1],
    // Left out by its kind, by its applicant, and for naming nobody.
    ['San Antonio', 'Green Arc Irrigation', 'Plumbing Irrigation Permit', '2026-11-12', false, 90],
    ['San Antonio', 'Marlow Mechanical', 'Plumbing Gas Permit', '2026-11-13', false, 4],
    ['San Antonio', 'Hartwell Plumbing', 'Plumbing Sewer Permit', '2026-11-13', false, 4],
    ['San Antonio', 'Hartwell Plumbing', 'Backflow Plumbing Permit', '2026-11-13', false, 4],
    ['San Antonio', 'Hartwell Plumbing', 'Mechanical Permit', '2026-11-13', false, 4],
    ['San Antonio', 'Dana Whitlock, Ridgeway Builders', 'Plumbing General Permit', '2026-11-14', true, 5],
    ['San Antonio', null, 'Plumbing General Permit', '2026-11-15', false, 1],
    ['San Antonio', '   ', 'Plumbing General Permit', '2026-11-15', false, 1],
    // Outside the twelve months, on both sides, and with no day.
    ['Austin', 'Juniper Pipe Co', 'Plumbing Permit', '2025-12-06', false, 50],
    ['Austin', 'Juniper Pipe Co', 'Plumbing Permit', '2025-12-07', false, 1],
    ['Austin', 'Kestrel Plumbing', 'Plumbing Permit', '2026-12-08', false, 50],
    ['Austin', 'Kestrel Plumbing', 'Plumbing Permit', null, false, 50],
    // Not the shape: read as nothing.
    ['', 'Nobody', 'Plumbing Permit', '2026-11-02', false, 1],
    ['Austin', 'Nobody', 'Plumbing Permit', '2026-11-02', false, 0],
    ['Austin', 'Nobody', 'Plumbing Permit', '2026-11-02', false, 'three'],
    'not an entry',
  ],
  jobs: [['San Antonio', 'Marlow Mechanical', '2026-11-10', 'Ridgeway Builders', 'Dana Whitlock, Ridgeway Builders']],
}

describe('the Scoreboard’s row of the month', () => {
  it('counts the view the page opens on, as the page counts it', () => {
    const ours = ourNameKeys({ names: ['Alder Creek Plumbing'], companyName: null })
    const row = scoreboardMonthRow(RAW, ours, TODAY)
    expect(row).toEqual({ month: '2026-12-01', as_of: TODAY, ...pageCount(RAW, ours, TODAY) })
    // Marlow 42 first, Juniper 38 second, then ours 37 beside Kestrel 37, a shared third place.
    expect(row.place).toBe(3)
    expect(row.our_count).toBe(37)
    expect(row.plumbers).toBe(7)
    expect(row.total).toBe(168)
    expect(row.places[OUR_SCORE_KEY]).toBe(3)
    expect(row.places[plumberKey('Kestrel Plumbing')]).toBe(3)
    expect(row.places[plumberKey('Wren & Daly')]).toBe(5)
    // Two plumbers with one permit each share the last place.
    expect(row.places[plumberKey('Sutter Brothers')]).toBe(6)
    expect(row.places[plumberKey('Quarry Street Plumbing')]).toBe(6)
  })

  it('keeps no place when no counted permit names us, and every other plumber still has one', () => {
    const none = ourNameKeys({ names: [], companyName: null })
    const row = scoreboardMonthRow(RAW, none, TODAY)
    expect(row).toEqual({ month: '2026-12-01', as_of: TODAY, ...pageCount(RAW, none, TODAY) })
    expect(row.place).toBeNull()
    expect(row.our_count).toBe(0)
    expect(row.places[OUR_SCORE_KEY]).toBeUndefined()
    // Alder Creek is a stranger now, with its two spellings folded as one plumber.
    expect(row.places[plumberKey('Alder Creek Plumbing')]).toBe(3)
    expect(row.plumbers).toBe(7)

    const stranger = ourNameKeys({ names: ['Nobody On Any Permit LLC'], companyName: 'Pennant Mechanical' })
    expect(scoreboardMonthRow(RAW, stranger, TODAY)).toEqual({ month: '2026-12-01', as_of: TODAY, ...pageCount(RAW, stranger, TODAY) })
  })

  it('agrees with the page on other days and other names of ours', () => {
    const cases: Array<[string, string[], string | null]> = [
      ['2026-12-07', ['Marlow Mechanical'], null],
      ['2026-12-07', ['Juniper Pipe Co', 'Kestrel Plumbing'], null],
      ['2026-12-07', [], 'Wren & Daly'],
      ['2026-11-30', ['Alder Creek Plumbing'], 'Sutter Brothers'],
      ['2026-06-05', ['Kestrel Plumbing'], null],
      ['2027-03-02', ['Quarry Street Plumbing'], null],
      ['2025-01-01', ['Alder Creek Plumbing'], null],
    ]
    for (const [today, names, companyName] of cases) {
      const ours = ourNameKeys({ names, companyName })
      const row = scoreboardMonthRow(RAW, ours, today)
      expect({ today, ...row }).toEqual({ today, month: `${today.slice(0, 7)}-01`, as_of: today, ...pageCount(RAW, ours, today) })
    }
  })

  it('reads an answer that is not the shape as an empty count, never a throw', () => {
    for (const raw of [null, undefined, 'x', 3, [], {}, { permits: 'x' }, { permits: [null, 4, {}] }]) {
      expect(scoreboardMonthRow(raw, new Set(), TODAY)).toEqual({ month: '2026-12-01', as_of: TODAY, place: null, plumbers: 0, our_count: 0, total: 0, places: {} })
    }
  })

  it('starts its twelve months where the page starts its own', () => {
    for (const today of ['2026-12-07', '2026-03-01', '2024-02-29', '2027-01-01']) expect(scoreboardMonthSince(today)).toBe(scoreSince(today, 'year'))
    expect(monthOf('2026-12-07')).toBe('2026-12-01')
    expect(monthOf('2027-01-31')).toBe('2027-01-01')
  })
})

describe('the names that are us, from the two settings as stored', () => {
  /** The browser's own reading of the same two rows (`ourNamesIo.ts`). */
  function pageKeys(namesText: string | null, issuerText: string | null): Set<string> {
    let companyName: string | null = null
    if (issuerText) {
      try {
        companyName = parsePhysicalInvoiceIssuerStoredJson(JSON.parse(issuerText)).companyName.trim() || null
      } catch {
        companyName = null
      }
    }
    return ourNameKeys({ names: parseOurNames(namesText), companyName })
  }

  it('reads the keys the page reads', () => {
    const names = storeOurNames(['Alder Creek Plumbing, LLC', '  Dana   Whitlock ', 'ALDER CREEK PLUMBING', '!!!'])
    const issuer = JSON.stringify({ companyName: ' Alder Creek Plumbing Inc. ', addressLine1: '100 Made Up Road' })
    const cases: Array<[string | null, string | null]> = [
      [names, issuer],
      [names, null],
      [null, issuer],
      [null, null],
      ['', ''],
      ['not json', '{ also not json'],
      [JSON.stringify({ names: 'one' }), JSON.stringify({ companyName: 7 })],
      [JSON.stringify(['Alder Creek Plumbing']), JSON.stringify(null)],
      [JSON.stringify({ names: [3, null, 'Kestrel Plumbing'] }), JSON.stringify({})],
    ]
    for (const [n, i] of cases) expect([...ourKeysFromSettings(n, i)].sort()).toEqual([...pageKeys(n, i)].sort())
    expect(ourKeysFromSettings(names, issuer).size).toBe(2)
  })

  it('names the two settings by the keys the page stores them under', () => {
    expect(SCOREBOARD_OUR_NAMES_KEY).toBe(OUR_NAMES_SETTINGS_KEY)
    expect(SCOREBOARD_ISSUER_KEY).toBe(APP_SETTINGS_KEY_PHYSICAL_INVOICE_ISSUER_V1)
  })
})
