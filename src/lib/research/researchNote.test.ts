import { describe, expect, it } from 'vitest'
import type { ParcelFacts } from '../../../supabase/functions/_shared/permitLookup'
import { plainSentence } from '../valuesInPlace'
import { foldLookups, type LookupCheckRow, type LookupRow } from './builderLookups'
import { TODAYS_SHEET, permitBand } from './permitBand'
import type { BuilderRow } from './permitBuilders'
import { scoresMiles as scoresMilesFromDoors } from './permitCityDoors'
import { scoresMiles } from './permitCityMiles'
import { DEFAULT_VALUE_FLOOR, type ContactHistory, type ResearchPermitRow } from './permitResearch'
import { LOT_NOT_HELD, LOT_NOT_OPENED, NOTE_FACTS, NOTE_FACT_LABELS, NOTE_LINE_HEAD, noteDeck, noteLineWords, noteNameWords, noteOfRow, noteTargets, officePointOf, researchNote, runSummary, runWaiting, runWords, type NoteInput, type RunRow } from './researchNote'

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
    builder_key: 'ridgewaybuilders',
    ...over,
  }
}

const TODAY = '2026-11-10'
const office = { lat: 29.42, lng: -98.49 }
const won: ContactHistory = { key: 'ridgewaybuilders', bids: 4, won: 1, last_bid_on: '2026-06-01', on_deck: false }
const history = new Map([[won.key, won]])

function builder(over: Partial<BuilderRow> = {}): BuilderRow {
  return {
    key: 'ridgewaybuilders',
    name: 'Ridgeway Builders',
    sample_contact: 'Ridgeway Builders',
    kind: null,
    mark: null,
    mark_reason: null,
    mark_by_name: null,
    mark_at: null,
    permits: 14,
    open: 5,
    last_permit_on: '2026-11-06',
    plumber: 'Lone Oak Plumbing',
    plumber_jobs: 5,
    bids: 4,
    won: 1,
    last_bid_on: '2026-06-01',
    declared: 12_400_000,
    declared_permits: 9,
    cities: ['Austin', 'San Antonio', 'Seguin'],
    ...over,
  }
}

const ninePermits = [
  ...Array.from({ length: 5 }, () => ({ plumber: 'Lone Oak Plumbing', plumber_permit_on: '2026-05-01' })),
  ...Array.from({ length: 3 }, () => ({ plumber: 'Tri-County Mechanical', plumber_permit_on: '2026-06-01' })),
  { plumber: 'Calder Pipe', plumber_permit_on: '2026-07-01' },
]

function lookupRow(over: Partial<LookupRow>): LookupRow {
  return { id: 'l1', builder_key: 'ridgewaybuilders', fact: 'person', value: 'Dana Whitlow', detail: 'Estimator', source_url: 'https://www.ridgeway.example/team', looked_up_on: '2026-11-08', looked_up_by: null, looked_up_how: 'agent', city: 'San Antonio', created_at: '2026-11-08T12:00:00Z', ...over }
}

const parcel: ParcelFacts = { prop_id: '1', situs: '100 SAMPLE ST', owner: 'Juniper Ridge Partners', owner_address: null, dba: null, land_value: 400_000, improvement_value: 0, total_value: 400_000, use_code: null, year_built: null, building_sf: null, acres: 2, detail_url: null }

function input(over: Partial<NoteInput> = {}): NoteInput {
  const deck = noteDeck('San Antonio', [row()], history, office, TODAY, DEFAULT_VALUE_FLOOR)
  return { card: deck.cards[0]!, todayYmd: TODAY, history, builder: builder(), permits: ninePermits, lookup: null, parcel: null, ...over }
}

const plain = (words: string): string => plainSentence(words)

describe('which permits a run reads (punch list #464, step 4)', () => {
  it('builds a deck as the skim builds it, and reads a card into the band the skim says', () => {
    const deck = noteDeck('San Antonio', [row(), row({ id: 'p2', work_type: 'Commercial site work', declared_value: 30_000 })], history, office, TODAY, DEFAULT_VALUE_FLOOR)
    expect(deck.cards).toHaveLength(2)
    expect(deck.ctx.scoreMiles).toBe(true)
    for (const card of deck.cards) expect(permitBand(card, deck.ctx, TODAYS_SHEET).band).toBe(card.row.id === 'p1' ? 'want' : 'not_fit')
  })

  it('reads the first band, then the second, and counts the last band without reading it', () => {
    const rows = [
      row(),
      row({ id: 'p2', work_type: 'Commercial remodel', contact: 'Northgate Commercial', builder_key: 'northgatecommercial' }),
      row({ id: 'p3', work_type: 'Commercial site work' }),
    ]
    const targets = noteTargets([noteDeck('San Antonio', rows, history, office, TODAY, DEFAULT_VALUE_FLOOR)], TODAYS_SHEET)
    expect(targets.want.map((t) => t.card.row.id)).toEqual(['p1'])
    expect(targets.acceptable.map((t) => t.card.row.id)).toEqual(['p2'])
    expect(targets.acceptable[0]?.band).toBe('acceptable')
    expect(targets.notFit).toBe(1)
  })

  it('reads a changed sheet: a permit moves band with the sheet a run is handed', () => {
    const decks = [noteDeck('San Antonio', [row()], history, office, TODAY, DEFAULT_VALUE_FLOOR)]
    const strict = { ...TODAYS_SHEET, wantKinds: [], acceptableKinds: ['new commercial', ...TODAYS_SHEET.acceptableKinds] }
    expect(noteTargets(decks, strict).want).toHaveLength(0)
    expect(noteTargets(decks, strict).acceptable).toHaveLength(1)
  })

  it("keeps one rule for a city's drive, whichever file it is read from", () => {
    expect(scoresMilesFromDoors).toBe(scoresMiles)
    expect(scoresMiles('San Antonio', office)).toBe(true)
    expect(scoresMiles('Austin', office)).toBe(false)
    expect(scoresMiles('San Antonio', null)).toBe(true)
  })

  it('reads the office from its address, else from the centre of the map', () => {
    expect(officePointOf(JSON.stringify({ address: '1 Sample Way', lat: 29.42, lng: -98.49 }), null)).toEqual({ lat: 29.42, lng: -98.49 })
    expect(officePointOf(null, JSON.stringify({ centerLat: 29.4, centerLng: -98.5, zoom: 10, addressLabel: 'Town' }))).toEqual({ lat: 29.4, lng: -98.5 })
    expect(officePointOf(JSON.stringify({ address: '', lat: 29.42, lng: -98.49 }), null)).toBeNull()
    expect(officePointOf('not json', JSON.stringify({ centerLat: 200, centerLng: -98.5, zoom: 10 }))).toBeNull()
    expect(officePointOf(null, null)).toBeNull()
  })
})

describe('the note (punch list #464, step 4)', () => {
  it('lists the facts in the drawing order, each with a label', () => {
    expect(NOTE_FACTS.map((k) => NOTE_FACT_LABELS[k])).toEqual(['The builder', 'Who plumbs for them', 'Us and them', 'How they pay', 'Who to call', 'The lot'])
  })

  it("says the builder's year of permits, with the feeds as its source", () => {
    const fact = researchNote(input()).facts.find((f) => f.key === 'builder')
    expect(plain(fact?.words ?? '')).toBe('14 permits in the last year, in 3 cities. $12M declared on 9 of them. 5 with no plumber yet.')
    expect(fact?.source).toBe("the cities' permit feeds")
    expect(fact?.words).toContain('⟪permits|14⟫')
  })

  it('names the one city, and leaves the dollars out when no permit declares any', () => {
    const fact = researchNote(input({ builder: builder({ permits: 1, open: 0, cities: ['Seguin'], declared: null, declared_permits: 0 }) })).facts.find((f) => f.key === 'builder')
    expect(plain(fact?.words ?? '')).toBe('1 permit in the last year, all in Seguin.')
  })

  it("says who plumbs for them in the profile's own words, and how tied they are", () => {
    const fact = researchNote(input()).facts.find((f) => f.key === 'plumbers')
    expect(plain(fact?.words ?? '')).toBe('Lone Oak Plumbing on 5 of the 9 jobs that name a plumber. Tri-County Mechanical on 3. Calder Pipe on 1. Leans to one plumber.')
    expect(fact?.source).toBe('plumbing permits on their own permit numbers')
  })

  it('says our bids, and that none in two years is a fact too', () => {
    expect(plain(researchNote(input()).facts.find((f) => f.key === 'us')?.words ?? '')).toBe('4 bids in two years, 1 won. The last was Jun 1.')
    const none = researchNote(input({ history: new Map() })).facts.find((f) => f.key === 'us')
    expect(none?.words).toBe('No bid of ours in two years.')
    expect(none?.source).toBe('our bids')
    const deck = new Map([[won.key, { ...won, bids: 0, won: 0, last_bid_on: null, on_deck: true }]])
    const onDeck = researchNote(input({ history: deck })).facts.find((f) => f.key === 'us')
    expect(onDeck?.words).toBe('No bid of ours in two years. They are on the calling deck.')
    expect(onDeck?.source).toBe('our bids and the calling deck')
  })

  it('says how they pay after our bids, from a payment of their own, and names it under Could not find without one', () => {
    const pay = { payers: [{ name: 'Ridgeway Builders', sameName: true, days: 41, payments: 3 }], everyone: { medianDays: 30, samples: 400 } }
    const note = researchNote(input({ pay }))
    expect(note.facts.map((f) => f.key).slice(2, 4)).toEqual(['us', 'pay'])
    const fact = note.facts.find((f) => f.key === 'pay')
    expect(plain(fact?.words ?? '')).toBe('They pay in about 41 days, over 3 payments. All our payers together pay in about 30 days.')
    expect(fact?.source).toBe('the Collect desk')
    expect(note.couldNotFind).not.toContain('How they pay. No payment of theirs is on record.')
    // No payment of their own: no fact, and the note says so for a name we have bid with, or a customer of ours.
    const none = researchNote(input({ pay: { payers: [], everyone: { medianDays: 30, samples: 400 }, customer: false } }))
    expect(none.facts.some((f) => f.key === 'pay')).toBe(false)
    expect(none.couldNotFind).toContain('How they pay. No payment of theirs is on record.')
    expect(researchNote(input({ pay: null })).couldNotFind).toContain('How they pay. No payment of theirs is on record.')
    expect(researchNote(input({ history: new Map(), pay: { payers: [], everyone: null, customer: true } })).couldNotFind).toContain('How they pay. No payment of theirs is on record.')
    // A name we never dealt with, no bid and no customer, has no pace to miss.
    expect(researchNote(input({ history: new Map(), pay: { payers: [], everyone: null, customer: false } })).couldNotFind).not.toContain('How they pay. No payment of theirs is on record.')
    expect(researchNote(input({ history: new Map(), pay: { payers: [], everyone: null } })).couldNotFind).not.toContain('How they pay. No payment of theirs is on record.')
    expect(researchNote(input({ history: new Map(), pay: null })).couldNotFind).not.toContain('How they pay. No payment of theirs is on record.')
    // A run that made no pay read says nothing either way, and neither does a permit that names nobody.
    expect(researchNote(input()).couldNotFind).not.toContain('How they pay. No payment of theirs is on record.')
    expect(researchNote(input({ pay: null, card: { ...input().card, row: row({ contact: null, builder_key: null }) }, builder: null })).couldNotFind).not.toContain('How they pay. No payment of theirs is on record.')
    // The card's one line does not change.
    expect(note.line).toBe(researchNote(input()).line)
  })

  it('says why the lost bids were lost, between the counts and the last day', () => {
    const losses = new Map([[won.key, { lost: 3, buckets: { gc_lost: 2, price: 1 }, unsaid: 0 }]])
    const us = researchNote(input({ losses })).facts.find((f) => f.key === 'us')
    expect(plain(us?.words ?? '')).toBe('4 bids in two years, 1 won. 3 lost: 2 the GC lost the project, 1 on price. Where the GC lost the project, nobody turned us down. The last was Jun 1.')
    expect(us?.source).toBe('our bids')
    // The card's one line keeps to the counts.
    expect(researchNote(input({ losses })).line).toBe(researchNote(input()).line)
    // A name with nothing lost, and a run that read no losses, say the counts alone.
    expect(plain(researchNote(input({ losses: new Map() })).facts.find((f) => f.key === 'us')?.words ?? '')).toBe('4 bids in two years, 1 won. The last was Jun 1.')
    expect(researchNote(input({ history: new Map(), losses })).facts.find((f) => f.key === 'us')?.words).toBe('No bid of ours in two years.')
  })

  it('says who to ask for from what was looked up, with its page and its day, and that nobody checked it', () => {
    const lookup = foldLookups([lookupRow({}), lookupRow({ id: 'l2', fact: 'phone', value: '(210) 555-0142', detail: '' })], []).get('ridgewaybuilders') ?? null
    const fact = researchNote(input({ lookup })).facts.find((f) => f.key === 'call')
    expect(plain(fact?.words ?? '')).toBe('Ask for Dana Whitlow, Estimator. Office (210) 555-0142. Looked up, not checked.')
    expect(fact?.source).toBe('ridgeway.example/team, read Nov 8')
  })

  it('leaves out a looked-up fact a person marked wrong, and drops the caution once every fact is checked', () => {
    const rows = [lookupRow({}), lookupRow({ id: 'l2', fact: 'phone', value: '(210) 555-0142', detail: '' })]
    const check = (id: string, lookup_id: string, verdict: LookupCheckRow['verdict']): LookupCheckRow => ({ id, lookup_id, verdict, said_by: null, said_at: '2026-11-09T12:00:00Z' })
    const wrongPerson = foldLookups(rows, [check('c1', 'l1', 'wrong'), check('c2', 'l2', 'checked')]).get('ridgewaybuilders') ?? null
    expect(plain(researchNote(input({ lookup: wrongPerson })).facts.find((f) => f.key === 'call')?.words ?? '')).toBe('Office (210) 555-0142.')
    const allWrong = foldLookups(rows, [check('c1', 'l1', 'wrong'), check('c2', 'l2', 'wrong')]).get('ridgewaybuilders') ?? null
    const note = researchNote(input({ lookup: allWrong }))
    expect(note.facts.some((f) => f.key === 'call')).toBe(false)
    expect(note.couldNotFind).toContain('Who to ask for, and an office phone.')
  })

  it("says the lot from the county's record a person's press kept", () => {
    expect(plain(researchNote(input({ parcel })).facts.find((f) => f.key === 'lot')?.words ?? '')).toBe('Owned by Juniper Ridge Partners. Nothing stands on it by the roll.')
    expect(plain(researchNote(input({ parcel: { ...parcel, year_built: '1998', improvement_value: 900_000 } })).facts.find((f) => f.key === 'lot')?.words ?? '')).toBe('Owned by Juniper Ridge Partners. A building from 1998 stands on it.')
    expect(plain(researchNote(input({ parcel: { ...parcel, improvement_value: null } })).facts.find((f) => f.key === 'lot')?.words ?? '')).toBe('Owned by Juniper Ridge Partners.')
    expect(researchNote(input({ parcel: { ...parcel, owner: ' ' } })).facts.some((f) => f.key === 'lot')).toBe(false)
  })

  it('tells a lot the county does not hold from a lot nobody has asked for', () => {
    expect(researchNote(input()).couldNotFind).toContain(LOT_NOT_OPENED)
    expect(researchNote(input({ noParcel: false })).couldNotFind).toContain(LOT_NOT_OPENED)
    const asked = researchNote(input({ noParcel: true })).couldNotFind
    expect(asked).toContain(LOT_NOT_HELD)
    expect(asked).not.toContain(LOT_NOT_OPENED)
    // A record the county holds wins over an old no parcel kept beside it.
    expect(researchNote(input({ parcel, noParcel: true })).couldNotFind).toEqual(['Who to ask for, and an office phone.'])
  })

  it('names what it could not find, in the order the facts are listed', () => {
    expect(researchNote(input()).couldNotFind).toEqual(['Who to ask for, and an office phone.', 'Who owns the lot. Nobody has opened it at the county yet.'])
    const unnamed = researchNote(input({ card: noteDeck('San Antonio', [row({ contact: null, builder_key: null })], history, office, TODAY, DEFAULT_VALUE_FLOOR).cards[0]!, builder: null, permits: [] }))
    expect(unnamed.facts).toEqual([])
    expect(unnamed.couldNotFind).toEqual(['Who the builder is. Nobody is named on the permit.', 'Who owns the lot. Nobody has opened it at the county yet.'])
    const noRow = researchNote(input({ builder: null, permits: [] }))
    expect(noRow.facts.map((f) => f.key)).toEqual(['us'])
    expect(noRow.couldNotFind[0]).toBe('Other permits under this name.')
  })

  it("writes the one line a band's card says, and none when there is nothing short to say", () => {
    const note = researchNote(input())
    expect(note.line).toBe('14 permits in the last year. Leans to one plumber. 4 bids in two years, 1 won.')
    expect(noteLineWords(note)).toBe(`${NOTE_LINE_HEAD} 14 permits in the last year. Leans to one plumber. 4 bids in two years, 1 won.`)
    expect(noteLineWords({ line: ' ' })).toBeNull()
  })

  it('names who a note is about', () => {
    expect(noteNameWords(input())).toBe('Ridgeway Builders')
    expect(noteNameWords(input({ builder: null }))).toBe('Ridgeway Builders')
  })

  it('reads a kept row back, and leaves out a fact this build does not know', () => {
    const note = researchNote(input())
    const kept = { facts: [...note.facts, { key: 'website', words: 'x', source: 'y' }, null] as never, could_not_find: [...note.couldNotFind, '', 3] as never, line: note.line }
    expect(noteOfRow(kept)).toEqual(note)
    expect(noteOfRow({ facts: 'no' as never, could_not_find: null as never, line: null as never })).toEqual({ facts: [], couldNotFind: [], line: '' })
  })
})

describe("a run's count (punch list #464, step 4)", () => {
  const run: RunRow = { ran_at: '2026-11-10T11:45:00Z', want: 12, want_read: 12, acceptable: 41, acceptable_read: 30, not_fit: 60, ms: 9000, error: null }

  it('says how many were read and how many wait', () => {
    expect(runWaiting(run)).toBe(11)
    expect(plain(runWords(run))).toBe('A robot read 12 of 12 in We want it and 30 of 41 in Acceptable. 11 wait for the next run.')
    expect(plain(runWords({ ...run, acceptable_read: 41 }))).toBe('A robot read 12 of 12 in We want it and 41 of 41 in Acceptable.')
    expect(plain(runWords({ ...run, acceptable_read: 40 }))).toBe('A robot read 12 of 12 in We want it and 40 of 41 in Acceptable. 1 waits for the next run.')
  })

  it('says a run that failed, with its reason', () => {
    expect(runWords({ ...run, error: 'Could not read the builders: timeout' })).toBe("The robot's last read did not finish: Could not read the builders: timeout")
  })

  it('sums a run up for the log', () => {
    expect(runSummary(run)).toBe('42 notes: 12 of 12 in We want it, 30 of 41 in Acceptable, 60 in Likely not a fit left unread.')
    expect(runSummary({ ...run, want_read: 1, acceptable_read: 0 })).toBe('1 note: 1 of 12 in We want it, 0 of 41 in Acceptable, 60 in Likely not a fit left unread.')
  })
})
