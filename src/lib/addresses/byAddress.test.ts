import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { normalizeAddressKey } from '../developments/notInIt'
import { addressesOnFile, typedFindsAddress, type AddressRow } from './addressesOnFile'
import { samePlaceKeys, type PlaceAnswer } from './lookAlikes'
import {
  ADDRESS_IDS_A_READ,
  BY_ADDRESS_WORDS,
  NO_PLACES,
  addressBandWords,
  addressBands,
  addressesByThing,
  thingAddresses,
  addressLines,
  addressScope,
  byAddressSentence,
  compareAddressKeys,
  groupByAddress,
  idRuns,
  placeOfAddress,
  placesOf,
  sortedLines,
} from './byAddress'

// Every address here is made up.
const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const QUARRY_LONG = '118 Old Quarry Trail, Sampleton, TX 78000'
const QUARRY_BARN = '118 Old Quarry Trl Barn, Sampleton, TX'
const QUARRY_120 = '120 Old Quarry Trl, Sampleton, TX'
const QUARRY_9 = '9 Old Quarry Trl, Sampleton, TX'
const CANYON = '412 Sample Canyon Dr, Exampleville, TX'
const RANCH_GATE = 'Old Quarry Ranch gate, Sampleton, TX'

const key = (address: string) => normalizeAddressKey(address)
const same = (a: string, b: string, isSame = true): PlaceAnswer => {
  const [keyA, keyB] = [key(a), key(b)].sort()
  return { keyA: keyA ?? '', keyB: keyB ?? '', same: isSame, byName: 'Sample Person', at: '2026-11-30T00:00:00Z' }
}

type Paper = { id: string; at: Array<string | null> }
const paper = (id: string, ...at: Array<string | null>): Paper => ({ id, at })
const at = (p: Paper) => p.at
const ids = (rows: ReadonlyArray<Paper>) => rows.map((r) => r.id)

describe('the place a key stands for', () => {
  it('a key no answer names is its own place', () => {
    expect(NO_PLACES.of('a b')).toBe('a b')
    expect(NO_PLACES.keysOf('a b')).toEqual(['a b'])
    expect(placesOf([same(QUARRY, QUARRY_BARN)]).of(key(CANYON))).toBe(key(CANYON))
  })

  it('Same place joins two keys under the smaller one, and Not the same joins nothing', () => {
    const places = placesOf([same(QUARRY, QUARRY_BARN), same(QUARRY, CANYON, false)])
    // The smaller key names the place: `…trail barn…` sorts before `…trail sampleton…`.
    expect(places.of(key(QUARRY_BARN))).toBe(key(QUARRY_BARN))
    expect(places.of(key(QUARRY))).toBe(key(QUARRY_BARN))
    expect(places.of(key(CANYON))).toBe(key(CANYON))
    expect(places.keysOf(key(QUARRY))).toEqual([key(QUARRY_BARN), key(QUARRY)])
  })

  it('a place joined to a second is joined to all the second is joined to, as samePlaceKeys reads it', () => {
    const answers = [same(QUARRY, QUARRY_BARN), same(QUARRY_BARN, RANCH_GATE), same(CANYON, QUARRY_120, false)]
    const places = placesOf(answers)
    for (const address of [QUARRY, QUARRY_BARN, RANCH_GATE, CANYON, QUARRY_120]) {
      expect(new Set(places.keysOf(key(address)))).toEqual(samePlaceKeys(key(address), answers))
    }
    expect(new Set([QUARRY, QUARRY_BARN, RANCH_GATE].map((a) => places.of(key(a)))).size).toBe(1)
  })

  it('two spellings with one cleaned key are one place with no answer at all, and a blank is no place', () => {
    expect(placeOfAddress(QUARRY)).toBe(placeOfAddress(QUARRY_LONG))
    expect(placeOfAddress('  ')).toBe('')
    expect(placeOfAddress(null)).toBe('')
    const joined = placesOf([same(QUARRY, QUARRY_BARN)])
    expect(placeOfAddress(QUARRY_BARN, joined)).toBe(placeOfAddress(QUARRY_LONG, joined))
  })
})

describe('the order of addresses', () => {
  it('one street stands together, in house order, and nine comes before a hundred and eighteen', () => {
    const sorted = [QUARRY_120, CANYON, QUARRY, QUARRY_9].map(key).sort(compareAddressKeys)
    expect(sorted).toEqual([QUARRY_9, QUARRY, QUARRY_120, CANYON].map(key))
  })

  it('an address with no house number sorts by its words, and the same key is level', () => {
    expect(compareAddressKeys(key(RANCH_GATE), key(CANYON))).toBeLessThan(0)
    expect(compareAddressKeys(key(QUARRY), key(QUARRY_LONG))).toBe(0)
    expect(compareAddressKeys('12a elm street', '12b elm street')).toBeLessThan(0)
    expect(compareAddressKeys('12 elm street', '12a elm street')).toBeLessThan(0)
  })
})

describe('a list under its addresses', () => {
  const rows = [paper('p1', CANYON), paper('p2', QUARRY_LONG), paper('p3', null), paper('p4', QUARRY), paper('p5', '   '), paper('p6', QUARRY)]

  it('two spellings stand under one address, named as most of its rows write it', () => {
    const groups = groupByAddress(rows, at)
    const quarry = groups.find((g) => g.place === key(QUARRY))
    expect(ids(quarry?.rows ?? [])).toEqual(['p2', 'p4', 'p6'])
    expect(quarry?.address).toBe(QUARRY)
    expect(quarry?.spellings).toEqual([QUARRY_LONG, QUARRY])
  })

  it('the rows with no address are last, and nothing drops out of the list', () => {
    const groups = groupByAddress(rows, at)
    expect(groups.map((g) => g.address)).toEqual([QUARRY, CANYON, ''])
    expect(ids(groups[groups.length - 1]?.rows ?? [])).toEqual(['p3', 'p5'])
    expect(groups.flatMap((g) => ids(g.rows)).sort()).toEqual(ids(rows).sort())
  })

  it('a list where every row has an address has no last group, and an empty list has no group', () => {
    expect(groupByAddress([paper('p1', QUARRY)], at).map((g) => g.place)).toEqual([key(QUARRY)])
    expect(groupByAddress([], at)).toEqual([])
  })

  it('a row at two addresses stands under each, and once under an address it names twice', () => {
    const split = [paper('inv1', QUARRY, CANYON), paper('inv2', QUARRY, QUARRY_LONG), paper('inv3')]
    const groups = groupByAddress(split, at)
    expect(groups.map((g) => [g.address, ids(g.rows)])).toEqual([
      [QUARRY, ['inv1', 'inv2']],
      [CANYON, ['inv1']],
      ['', ['inv3']],
    ])
  })

  it('a row with one blank address and one real one is not in the last group', () => {
    expect(groupByAddress([paper('inv1', null, CANYON)], at).map((g) => g.address)).toEqual([CANYON])
  })

  it('spellings answered Same place are one group, under the spelling most rows write', () => {
    const answered = [paper('p1', QUARRY_BARN), paper('p2', QUARRY_BARN), paper('p3', QUARRY)]
    expect(groupByAddress(answered, at).length).toBe(2)
    const joined = groupByAddress(answered, at, placesOf([same(QUARRY, QUARRY_BARN)]))
    expect(joined.length).toBe(1)
    expect(joined[0]?.address).toBe(QUARRY_BARN)
    expect(ids(joined[0]?.rows ?? [])).toEqual(['p1', 'p2', 'p3'])
  })

  it('the flat run marks each group’s first row, and every line has an id of its own', () => {
    const lines = addressLines(groupByAddress([paper('inv1', QUARRY, CANYON), paper('inv2', QUARRY), paper('inv3')], at))
    expect(lines.map((l) => [l.row.id, l.first])).toEqual([
      ['inv1', true],
      ['inv2', false],
      ['inv1', true],
      ['inv3', true],
    ])
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length)
    expect(lines[3]?.group.place).toBe('')
  })
})

describe('the lines a list draws', () => {
  const rows = [paper('inv1', QUARRY, CANYON), paper('inv2', QUARRY), paper('inv3')]

  it('unsorted, the rows stand as they came, with no band', () => {
    expect(sortedLines(rows, (r) => r.id, null)).toEqual(rows.map((row) => ({ row, id: row.id, band: null })))
  })

  it('sorted, a group’s first row carries its band, and a row drawn twice has two ids', () => {
    const lines = sortedLines(rows, (r) => r.id, groupByAddress(rows, at))
    expect(lines.map((l) => [l.row.id, l.band?.address ?? null])).toEqual([
      ['inv1', QUARRY],
      ['inv2', null],
      ['inv1', CANYON],
      ['inv3', ''],
    ])
    expect(new Set(lines.map((l) => l.id)).size).toBe(4)
    expect(lines[0]?.id).toBe(`${key(QUARRY)}|inv1`)
  })
})

describe('a row that hangs off a job or a bid', () => {
  const byThing = addressesByThing([
    { kind: 'job', id: 'j1', address: `  ${QUARRY}  `, developmentId: null },
    { kind: 'job', id: 'j2', address: null, developmentId: null },
    { kind: 'bid', id: 'b1', address: CANYON, developmentId: null },
  ])

  it('is at its job’s or its bid’s address, and at none when that has no address', () => {
    expect(thingAddresses([{ kind: 'job', id: 'j1' }], byThing)).toEqual([QUARRY])
    expect(thingAddresses([{ kind: 'job', id: 'j1' }, { kind: 'bid', id: 'b1' }], byThing)).toEqual([QUARRY, CANYON])
    expect(thingAddresses([{ kind: 'job', id: 'j2' }, { kind: 'job', id: null }, { kind: 'bid', id: 'j1' }], byThing)).toEqual([])
    expect(thingAddresses([], byThing)).toEqual([])
  })

  it('a list that is not a table takes the groups as bands, the last one named No address', () => {
    const photos = [{ id: 'p1', on: [{ kind: 'job' as const, id: 'j1' }] }, { id: 'p2', on: [{ kind: 'job' as const, id: 'j2' }] }, { id: 'p3', on: [{ kind: 'bid' as const, id: 'b1' }] }]
    const bands = addressBands(groupByAddress(photos, (p) => thingAddresses(p.on, byThing)))
    expect(bands.map((b) => [b.key, b.label, b.rows.map((r) => r.id)])).toEqual([
      [`at:${key(QUARRY)}`, QUARRY, ['p1']],
      [`at:${key(CANYON)}`, CANYON, ['p3']],
      ['no-address', BY_ADDRESS_WORDS.noAddress, ['p2']],
    ])
  })
})

describe('the words', () => {
  const groups = groupByAddress([paper('p1', QUARRY), paper('p2', QUARRY), paper('p3', CANYON), paper('p4', null)], at)

  it('a band says its address and its count, and the last band says why its rows are there', () => {
    const first = addressBandWords(groups[0] ?? { place: '', address: '', rows: [] }, 'job')
    expect(plainSentence(first.title)).toBe(QUARRY)
    expect(plainSentence(first.note)).toBe('2 jobs')
    const last = addressBandWords(groups[groups.length - 1] ?? { place: '', address: '', rows: [] }, 'job')
    expect(last.title).toBe(BY_ADDRESS_WORDS.noAddress)
    expect(plainSentence(last.note)).toBe('1 job names no address.')
    expect(plainSentence(addressBandWords({ place: '', address: '', rows: [1, 2] }, 'supply invoice').note)).toBe('2 supply invoices name no address.')
  })

  it('the line over the list counts the addresses, says what is last, and says when the list was cut', () => {
    expect(plainSentence(byAddressSentence(groups, 'job'))).toBe('2 addresses. 1 job with no address is last.')
    expect(plainSentence(byAddressSentence(groups, 'job', { read: 200, max: 200 }))).toBe('2 addresses. 1 job with no address is last. These are the newest 200 jobs.')
    expect(plainSentence(byAddressSentence(groups, 'job', { read: 4, max: 200 }))).toBe('2 addresses. 1 job with no address is last.')
    expect(plainSentence(byAddressSentence(groupByAddress([paper('p1', QUARRY)], at), 'bid'))).toBe('1 address.')
    expect(plainSentence(byAddressSentence(groupByAddress([paper('p1'), paper('p2')], at), 'bid'))).toBe('2 bids name no address.')
    expect(byAddressSentence([], 'job')).toBe('')
  })
})

describe('what is at a picked address', () => {
  const job = (id: string, address: string | null, developmentId: string | null = null): AddressRow => ({ kind: 'job', id, address, developmentId, label: `J${id}` })
  const bid = (id: string, address: string | null, developmentId: string | null = null): AddressRow => ({ kind: 'bid', id, address, developmentId, label: `B${id}` })
  const DEVS = new Map([['d1', 'Old Quarry Ranch'], ['d2', 'Sample Flats']])
  const list = addressesOnFile([job('1', QUARRY, 'd1'), job('2', QUARRY_LONG, 'd1'), bid('7', QUARRY), job('3', QUARRY_BARN), job('4', CANYON, 'd2'), bid('8', CANYON, 'd2')], DEVS)

  it('every job and bid under the key, however it is written', () => {
    const scope = addressScope(list, key(QUARRY))
    expect(scope?.keys).toEqual([key(QUARRY)])
    expect(scope?.jobIds).toEqual(['1', '2'])
    expect(scope?.bidIds).toEqual(['7'])
    expect(scope?.address).toBe(QUARRY)
    expect(scope?.spellings).toEqual([QUARRY, QUARRY_LONG])
    expect(scope?.development).toEqual({ id: 'd1', name: 'Old Quarry Ranch' })
  })

  it('a spelling answered Same place brings its jobs, the picked key first', () => {
    const scope = addressScope(list, key(QUARRY_BARN), [same(QUARRY, QUARRY_BARN)])
    expect(scope?.keys).toEqual([key(QUARRY_BARN), key(QUARRY)])
    expect(scope?.jobIds).toEqual(['3', '1', '2'])
    expect(scope?.bidIds).toEqual(['7'])
    expect(scope?.address).toBe(QUARRY_BARN)
    expect(scope?.development).toEqual({ id: 'd1', name: 'Old Quarry Ranch' })
  })

  it('two developments at one place name none', () => {
    expect(addressScope(list, key(QUARRY), [same(QUARRY, CANYON)])?.development).toBeNull()
  })

  it('a key with nothing on file still has a scope, and a blank key has none', () => {
    const scope = addressScope(list, key(QUARRY_120))
    expect(scope).toEqual({ keys: [key(QUARRY_120)], address: key(QUARRY_120), spellings: [], jobIds: [], bidIds: [], things: [], development: null })
    expect(addressScope(list, '  ')).toBeNull()
  })

  it('a key not on file is named as the busiest spelling of its place', () => {
    const scope = addressScope(list, key(QUARRY_120), [same(QUARRY_120, QUARRY), same(QUARRY_120, QUARRY_BARN)])
    expect(scope?.address).toBe(QUARRY)
    expect(scope?.jobIds.sort()).toEqual(['1', '2', '3'])
  })

  it('a long run of ids is asked in turns, and none is lost', () => {
    const many = Array.from({ length: 95 }, (_, i) => `id${i}`)
    const runs = idRuns(many)
    expect(runs.map((r) => r.length)).toEqual([ADDRESS_IDS_A_READ, ADDRESS_IDS_A_READ, 15])
    expect(runs.flat()).toEqual(many)
    expect(idRuns([])).toEqual([])
    expect(idRuns(['a', 'b'], 0)).toEqual([['a'], ['b']])
  })
})

describe('what a person typed finds an address', () => {
  it('by its start, by a word in the middle, and by a short form the key spells out', () => {
    expect(typedFindsAddress(QUARRY, '118 old q')).toBe(true)
    expect(typedFindsAddress(QUARRY, 'quarry tr')).toBe(true)
    expect(typedFindsAddress(QUARRY, 'Quarry Trail')).toBe(true)
    expect(typedFindsAddress(QUARRY_LONG, 'old quarry trl')).toBe(true)
    expect(typedFindsAddress(QUARRY, 'sampleton')).toBe(true)
  })

  it('not by another street, not under three characters, and never a blank address', () => {
    expect(typedFindsAddress(QUARRY, 'canyon')).toBe(false)
    expect(typedFindsAddress(QUARRY, '11')).toBe(false)
    expect(typedFindsAddress(QUARRY, 'quarry old')).toBe(false)
    expect(typedFindsAddress(null, 'quarry')).toBe(false)
    expect(typedFindsAddress('   ', 'quarry')).toBe(false)
  })
})
