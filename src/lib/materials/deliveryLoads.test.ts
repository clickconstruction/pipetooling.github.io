import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { deliveriesByDay, repPress } from './deliveriesByDay'
import {
  WORK_ON_THE_SCHEDULE,
  barName,
  barsToName,
  houseOfName,
  newestJobByBid,
  orderJobWords,
  orderLineFacts,
  orderLoads,
  repLookups,
  waitLoads,
  withReps,
  type BarLite,
  type BarNames,
  type HouseContactLite,
  type OrderJobLite,
  type OrderLineLite,
  type SubmittalItemLite,
  type SubmittalPartLite,
  type WaitLite,
  type WaitLoadRows,
  orderBidWords,
} from './deliveryLoads'

/** The mock-up's day: Tue Dec 8 2026. Every name, number and place is made up. */
const TODAY = '2026-12-08'

const names: BarNames = { trades: new Map([['pkg-plumb', 'Plumbing']]), lines: new Map([['bar-rough', 'Rough-in, level 2']]) }
const bar = (over: Partial<BarLite> & { id: string }): BarLite => ({ start: '2026-12-09', label: null, kind: 'line', package_id: 'pkg-plumb', ...over })
const wait = (over: Partial<WaitLite> & { id: string }): WaitLite => ({ project_id: 'proj-cedar', kind: 'delivery', title: 'Cast iron, level 2', who: 'Larkspur Supply', package_id: 'pkg-plumb', asked_on: '2026-12-01', expected_on: TODAY, shipped_on: null, done_on: null, ...over })

describe('a bar\'s name, as the Schedule window words it', () => {
  it('a trade\'s bar is its trade and its line', () => {
    expect(barName(bar({ id: 'bar-rough' }), names)).toBe('Plumbing · Rough-in, level 2')
  })

  it('an inspection or an added bar goes by its own label', () => {
    expect(barName(bar({ id: 'bar-insp', kind: 'inspection', label: 'Top-out inspection', package_id: null }), names)).toBe('Top-out inspection')
    expect(barsToName([bar({ id: 'bar-insp', label: 'Top-out inspection' }), bar({ id: 'bar-rough' })]).map((b) => b.id)).toEqual(['bar-rough'])
  })

  it('a bar the read cannot name says so in plain words', () => {
    expect(barName(bar({ id: 'bar-gone' }), names)).toBe(WORK_ON_THE_SCHEDULE)
    expect(barName(bar({ id: 'bar-rough', package_id: null }), names)).toBe(WORK_ON_THE_SCHEDULE)
  })
})

describe('the delivery waits as loads', () => {
  const rows = (over: Partial<WaitLoadRows> = {}): WaitLoadRows => ({
    waits: [wait({ id: 'w1' })],
    holds: [{ wait_id: 'w1', activity_id: 'bar-rough' }],
    bars: [bar({ id: 'bar-rough' })],
    gcProjects: [{ project_id: 'proj-cedar', billing_job_id: 'job-cedar', closed_on: null, lost_on: null }],
    projects: [{ id: 'proj-cedar', name: 'Cedar Hollow Lofts' }],
    names,
    ...over,
  })

  it('one wait is one load: the project\'s name, its billing job, and the bar it holds', () => {
    expect(waitLoads(rows())).toEqual([
      {
        id: 'wait:w1',
        source: 'wait',
        title: 'Cast iron, level 2',
        job: 'Cedar Hollow Lofts',
        jobId: 'job-cedar',
        projectId: 'proj-cedar',
        lineIds: [],
        from: 'Larkspur Supply',
        orderedOn: '2026-12-01',
        expectedOn: TODAY,
        shippedOn: null,
        arrival: null,
        holds: [{ name: 'Plumbing · Rough-in, level 2', start: '2026-12-09' }],
        rep: null,
      },
    ])
  })

  it('reads on the list as the mock-up\'s first row', () => {
    const row = deliveriesByDay(waitLoads(rows()), TODAY)[0]?.rows[0]
    expect(row?.standing).toBe('call')
    expect(plainSentence(row?.detail ?? '')).toBe('Cedar Hollow Lofts · Plumbing · Rough-in, level 2 starts tomorrow and cannot without it')
  })

  it('an empty who names no supplier, so the load carries none (finding 1086)', () => {
    expect(waitLoads(rows({ waits: [wait({ id: 'w1', who: '  ' })] }))[0]?.from).toBe('')
    expect(waitLoads(rows({ waits: [wait({ id: 'w1', who: 'The supplier' })] }))[0]?.from).toBe('')
  })

  it('a wait that is not a delivery, or on a job that closed or was lost, is left out', () => {
    expect(waitLoads(rows({ waits: [wait({ id: 'w1', kind: 'permit' })] }))).toEqual([])
    expect(waitLoads(rows({ gcProjects: [{ project_id: 'proj-cedar', billing_job_id: null, closed_on: '2026-11-30', lost_on: null }] }))).toEqual([])
    expect(waitLoads(rows({ gcProjects: [{ project_id: 'proj-cedar', billing_job_id: null, closed_on: null, lost_on: '2026-11-02' }] }))).toEqual([])
  })

  it('a project with no billing job has no job id, and a bar the read did not find holds nothing', () => {
    const [load] = waitLoads(rows({ gcProjects: [], bars: [] }))
    expect(load?.jobId).toBeNull()
    expect(load?.holds).toEqual([])
  })

  it('a wait pressed On site today is in for the day', () => {
    const [load] = waitLoads(rows({ waits: [wait({ id: 'w1', done_on: TODAY })] }))
    expect(load?.arrival).toEqual({ on: TODAY, at: null, answer: null, missing: null })
  })
})

const line = (over: Partial<OrderLineLite> & { id: string }): OrderLineLite => ({ bid_id: 'bid-1', label: '', tag: null, part_key: null, po_ref: '', stage: null, ordered_on: '2026-12-03', expected_on: null, delivered_on: null, sort_order: 0, created_at: '2026-12-03T15:00:00Z', ...over })
const job = (over: Partial<OrderJobLite> & { id: string }): OrderJobLite => ({ bid_id: 'bid-1', hcp_number: '', click_number: '9001', job_name: 'Tamarack Court', created_at: '2026-11-01T15:00:00Z', ...over })
const noFacts = { jobs: [], stageDates: new Map(), lines: new Map() }

describe('the job made from a bid', () => {
  it('is the newest where a bid has more than one', () => {
    const jobs = [job({ id: 'j-old', created_at: '2026-10-01T15:00:00Z' }), job({ id: 'j-new', created_at: '2026-11-20T15:00:00Z' }), job({ id: 'j-none', bid_id: null })]
    expect(newestJobByBid(jobs).get('bid-1')?.id).toBe('j-new')
  })

  it('is named by its number and its name, as the Materials screens name a job', () => {
    expect(orderJobWords(job({ id: 'j1' }))).toBe('9001 · Tamarack Court')
    expect(orderJobWords(job({ id: 'j1', click_number: '', job_name: 'Tamarack Court' }))).toBe('Tamarack Court')
  })
})

describe('the procurement log\'s ordered lines as loads', () => {
  it('a hand line with no day yet is the mock-up\'s last row', () => {
    const loads = orderLoads([line({ id: 'l1', label: 'Backflow preventers' })], noFacts, TODAY)
    expect(loads).toEqual([
      { id: 'order:l1', source: 'order', title: 'Backflow preventers', job: '', jobId: null, projectId: null, lineIds: ['l1'], from: '', orderedOn: '2026-12-03', expectedOn: null, shippedOn: null, arrival: null, holds: [], rep: null },
    ])
    const [section] = deliveriesByDay(loads, TODAY)
    expect(section?.kind).toBe('noDay')
    expect(plainSentence(section?.rows[0]?.detail ?? '')).toBe('Purchase order sent Dec 3')
  })

  it('a line not ordered yet, or delivered on an earlier day, is not a load', () => {
    expect(orderLoads([line({ id: 'l1', ordered_on: null }), line({ id: 'l2', delivered_on: '2026-12-07' })], noFacts, TODAY)).toEqual([])
  })

  it('one purchase order due one day is one load, named by its first line and how many more', () => {
    const lines = [
      line({ id: 'l2', label: 'Copper, 3/4 in.', po_ref: 'PO-118', expected_on: '2026-12-10', sort_order: 2, ordered_on: '2026-12-02' }),
      line({ id: 'l1', label: 'Water heaters, 6', po_ref: 'po-118 ', expected_on: '2026-12-10', sort_order: 1 }),
      line({ id: 'l3', label: 'Trim kits', po_ref: 'PO-118', expected_on: '2026-12-10', sort_order: 3 }),
    ]
    const [load, ...rest] = orderLoads(lines, noFacts, TODAY)
    expect(rest).toEqual([])
    expect(load?.id).toBe('order:l1')
    expect(load?.title).toBe('Water heaters, 6 and 2 more')
    expect(load?.lineIds).toEqual(['l1', 'l2', 'l3'])
    expect(load?.orderedOn).toBe('2026-12-02')
    expect(load?.expectedOn).toBe('2026-12-10')
  })

  it('the same number on another day, on another bid, or on no number at all, stands apart', () => {
    const lines = [
      line({ id: 'l1', label: 'A', po_ref: 'PO-118', expected_on: '2026-12-10' }),
      line({ id: 'l2', label: 'B', po_ref: 'PO-118', expected_on: '2026-12-11' }),
      line({ id: 'l3', label: 'C', po_ref: 'PO-118', expected_on: '2026-12-10', bid_id: 'bid-2' }),
      line({ id: 'l4', label: 'D', expected_on: '2026-12-10' }),
      line({ id: 'l5', label: 'E', expected_on: '2026-12-10' }),
    ]
    expect(orderLoads(lines, noFacts, TODAY).map((l) => l.lineIds)).toEqual([['l1'], ['l2'], ['l4'], ['l5'], ['l3']])
  })

  it('the lines of an order that came today stand apart from the ones still out', () => {
    const lines = [line({ id: 'l1', label: 'Copper, 3/4 in.', po_ref: 'PO-9', expected_on: TODAY, delivered_on: TODAY }), line({ id: 'l2', label: 'Copper, 1 in.', po_ref: 'PO-9', expected_on: TODAY })]
    const loads = orderLoads(lines, noFacts, TODAY)
    expect(loads.map((l) => [l.title, l.arrival?.on ?? null])).toEqual([['Copper, 3/4 in.', TODAY], ['Copper, 1 in.', null]])
    expect(deliveriesByDay(loads, TODAY)[0]?.rows.map((r) => r.standing)).toEqual(['due', 'in'])
  })

  it('a load is for the job made from its bid, and holds the stage its line is for', () => {
    const facts = { jobs: [job({ id: 'j1' })], stageDates: new Map([['j1', { rough_in: '2026-12-09', trim_set: '2027-01-11' }]]), lines: new Map() }
    const [load] = orderLoads([line({ id: 'l1', label: 'Cast iron, level 2', stage: 'rough_in', expected_on: TODAY })], facts, TODAY)
    expect(load?.job).toBe('9001 · Tamarack Court')
    expect(load?.jobId).toBe('j1')
    expect(load?.holds).toEqual([{ name: 'Rough In', start: '2026-12-09' }])
    const row = deliveriesByDay(load ? [load] : [], TODAY)[0]?.rows[0]
    expect(row?.standing).toBe('call')
    expect(plainSentence(row?.detail ?? '')).toBe('9001 · Tamarack Court · Rough In starts tomorrow and cannot without it')
  })

  it('a stage with no window on the job, or a bid that is no job yet, holds nothing', () => {
    const facts = { jobs: [job({ id: 'j1' })], stageDates: new Map([['j1', { trim_set: '2027-01-11' }]]), lines: new Map() }
    expect(orderLoads([line({ id: 'l1', label: 'Cast iron', stage: 'rough_in' })], facts, TODAY)[0]?.holds).toEqual([])
    expect(orderLoads([line({ id: 'l1', label: 'Cast iron', stage: 'rough_in' })], noFacts, TODAY)[0]?.holds).toEqual([])
  })
})

describe('what the submittal says a line is', () => {
  const revisions = [
    { id: 'rev-1', bid_id: 'bid-1', rev_number: 1 },
    { id: 'rev-2', bid_id: 'bid-1', rev_number: 2 },
    { id: 'rev-other', bid_id: 'bid-2', rev_number: 5 },
  ]
  const item = (over: Partial<SubmittalItemLite> & { id: string }): SubmittalItemLite => ({ submittal_id: 'rev-2', tag: 'WH-1', supply_house_id: 'h-lark', submitted_manufacturer: null, submitted_model: null, submitted_label: null, specified_manufacturer: null, specified_model: null, specified_description: null, ...over })
  const part = (over: Partial<SubmittalPartLite> & { id: string }): SubmittalPartLite => ({ bid_id: 'bid-1', item_id: 'i-new', procure_key: 'k-carrier', label: 'Closet carrier', supply_house_id: 'h-pecan', stage: null, ...over })
  const houses = [{ id: 'h-lark', name: 'Larkspur Supply' }, { id: 'h-pecan', name: 'Pecan Supply Co' }]

  it('a tag\'s line reads the newest revision that carries the tag: its product and its house', () => {
    const items = [
      item({ id: 'i-old', submittal_id: 'rev-1', submitted_manufacturer: 'Oldmake', submitted_model: 'A1' }),
      item({ id: 'i-new', submitted_manufacturer: 'Brightwell', submitted_model: 'BW-50' }),
      item({ id: 'i-other', submittal_id: 'rev-other', submitted_label: 'Another bid\'s heater' }),
    ]
    const facts = orderLineFacts([line({ id: 'l1', tag: 'WH-1' })], { revisions, items, parts: [], houses })
    expect(facts.get('l1')).toEqual({ name: 'Brightwell BW-50', house: 'Larkspur Supply', stage: null })
  })

  it('a row that stands on an earlier revision is still named, by what was specified when nothing was submitted', () => {
    const items = [item({ id: 'i-old', submittal_id: 'rev-1', tag: 'LAV-2', supply_house_id: null, specified_description: 'Wall hung lavatory' })]
    expect(orderLineFacts([line({ id: 'l1', tag: 'LAV-2' })], { revisions, items, parts: [], houses }).get('l1')).toEqual({ name: 'Wall hung lavatory', house: '', stage: null })
  })

  it('a part\'s line reads the part with its key: its label, its house, and Rough In for a carrier with no stage', () => {
    const items = [item({ id: 'i-old', submittal_id: 'rev-1' }), item({ id: 'i-new' })]
    const parts = [part({ id: 'p-old', item_id: 'i-old', label: 'Closet carrier, old' }), part({ id: 'p-new' }), part({ id: 'p-far', bid_id: 'bid-2', label: 'Another bid\'s carrier' })]
    const facts = orderLineFacts([line({ id: 'l1', tag: 'WC-1', part_key: 'k-carrier' }), line({ id: 'l2', part_key: 'k-none' })], { revisions, items, parts, houses })
    expect(facts.get('l1')).toEqual({ name: 'Closet carrier', house: 'Pecan Supply Co', stage: 'rough_in' })
    expect(facts.has('l2')).toBe(false)
  })

  it('names a load and its house from the facts, and the house only when its lines agree', () => {
    const lines = [line({ id: 'l1', tag: 'WH-1', po_ref: 'PO-7', expected_on: TODAY }), line({ id: 'l2', tag: 'WC-1', part_key: 'k-carrier', po_ref: 'PO-7', expected_on: TODAY, sort_order: 1 })]
    const same = new Map([['l1', { name: 'Brightwell BW-50', house: 'Larkspur Supply', stage: null }], ['l2', { name: 'Closet carrier', house: 'Larkspur Supply', stage: 'rough_in' as const }]])
    const [one] = orderLoads(lines, { jobs: [job({ id: 'j1' })], stageDates: new Map([['j1', { rough_in: '2026-12-09' }]]), lines: same }, TODAY)
    expect(one?.title).toBe('Brightwell BW-50 and 1 more')
    expect(one?.from).toBe('Larkspur Supply')
    expect(one?.holds).toEqual([{ name: 'Rough In', start: '2026-12-09' }])
    const mixed = new Map([['l1', { name: 'Brightwell BW-50', house: 'Larkspur Supply', stage: null }], ['l2', { name: 'Closet carrier', house: 'Pecan Supply Co', stage: null }]])
    expect(orderLoads(lines, { ...noFacts, lines: mixed }, TODAY)[0]?.from).toBe('')
  })

  it('a line nothing names goes by its tag', () => {
    expect(orderLoads([line({ id: 'l1', tag: 'UR-3' })], noFacts, TODAY)[0]?.title).toBe('UR-3')
  })
})

describe('the rep', () => {
  const houses = [{ id: 'h-lark', name: 'Larkspur Supply' }, { id: 'h-pecan', name: 'Pecan Supply Co' }, { id: 'h-twin-a', name: 'Twin Forks' }, { id: 'h-twin-b', name: 'twin forks' }]
  const contact = (over: Partial<HouseContactLite> & { id: string }): HouseContactLite => ({ supply_house_id: 'h-lark', name: 'Dana Whitlow', phone: '(512) 555-0142', is_default: false, archived_at: null, ...over })
  const [load] = waitLoads({ waits: [wait({ id: 'w1', who: 'larkspur supply ' })], holds: [], bars: [], gcProjects: [{ project_id: 'proj-cedar', billing_job_id: 'job-cedar', closed_on: null, lost_on: null }], projects: [{ id: 'proj-cedar', name: 'Cedar Hollow Lofts' }], names })
  const cedar = load!

  it('finds the house by the same name, whatever the capitals, and never guesses between two', () => {
    expect(houseOfName(houses, ' LARKSPUR supply ')?.id).toBe('h-lark')
    expect(houseOfName(houses, 'Larkspur')).toBeNull()
    expect(houseOfName(houses, 'Twin Forks')).toBeNull()
    expect(houseOfName(houses, '')).toBeNull()
  })

  it('asks for the houses the loads name and the jobs they are for', () => {
    expect(repLookups([cedar, { ...cedar, id: 'wait:w2', from: 'the supplier', jobId: 'job-other' }], houses)).toEqual({ houseIds: ['h-lark'], jobIds: ['job-cedar'] })
  })

  it('the job\'s account rep comes first', () => {
    const contacts = [contact({ id: 'c-usual', name: 'Counter desk', phone: '512-555-0100', is_default: true }), contact({ id: 'c-rep' })]
    const [withRep] = withReps([cedar], { houses, accounts: [{ job_id: 'job-cedar', supply_house_id: 'h-lark', rep_contact_id: 'c-rep' }], contacts })
    expect(withRep?.rep).toEqual({ name: 'Dana Whitlow', phone: '(512) 555-0142' })
    expect(repPress(withRep!)).toEqual({ kind: 'call', label: 'Call the rep', href: 'tel:+15125550142', who: 'Dana Whitlow at larkspur supply' })
  })

  it('else the house\'s default contact with a phone', () => {
    const contacts = [contact({ id: 'c-usual', name: 'Counter desk', phone: '512-555-0100', is_default: true }), contact({ id: 'c-other', name: 'Someone else' })]
    expect(withReps([cedar], { houses, accounts: [], contacts })[0]?.rep).toEqual({ name: 'Counter desk', phone: '512-555-0100' })
    // The account's rep has no phone: the default contact is called.
    const noPhone = [contact({ id: 'c-rep', phone: ' ' }), contact({ id: 'c-usual', name: 'Counter desk', phone: '512-555-0100', is_default: true })]
    expect(withReps([cedar], { houses, accounts: [{ job_id: 'job-cedar', supply_house_id: 'h-lark', rep_contact_id: 'c-rep' }], contacts: noPhone })[0]?.rep?.name).toBe('Counter desk')
  })

  it('no house, no phone, an archived contact or another house\'s contact: no rep, and the row says so', () => {
    const none = withReps([cedar], { houses, accounts: [], contacts: [contact({ id: 'c1', is_default: true, phone: null }), contact({ id: 'c2', is_default: true, archived_at: '2026-11-01T00:00:00Z' }), contact({ id: 'c3', is_default: true, supply_house_id: 'h-pecan' })] })[0]!
    expect(none.rep).toBeNull()
    expect(repPress(none)).toEqual({ kind: 'none', words: 'No rep is on file for larkspur supply.', door: 'supplyHouses' })
    const stranger = withReps([{ ...cedar, from: 'A truck from the factory' }], { houses, accounts: [], contacts: [contact({ id: 'c1', is_default: true })] })[0]!
    expect(stranger.rep).toBeNull()
    // Another job's account at the same house is not this job's rep.
    expect(withReps([cedar], { houses, accounts: [{ job_id: 'job-other', supply_house_id: 'h-lark', rep_contact_id: 'c-rep' }], contacts: [contact({ id: 'c-rep' })] })[0]?.rep).toBeNull()
  })
})

describe('a load whose job the reader cannot open (finding 1085)', () => {
  it('is named from its bid, and from its job when the job came back', () => {
    const lines = [line({ id: 'l1', label: 'Backflow preventers' })]
    const bids = [{ id: 'bid-1', bid_number: '398', project_name: 'Cedar Hollow Lofts' }]
    expect(orderLoads(lines, { ...noFacts, bids }, TODAY)[0]?.job).toBe('Bid 398 · Cedar Hollow Lofts')
    expect(orderLoads(lines, { ...noFacts, jobs: [job({ id: 'job-1' })], bids }, TODAY)[0]?.job).toBe('9001 · Tamarack Court')
  })

  it('says what the bid has: a number alone, a name alone, or nothing when no bid came back either', () => {
    expect(orderBidWords({ bid_number: ' 398 ', project_name: null })).toBe('Bid 398')
    expect(orderBidWords({ bid_number: null, project_name: 'Cedar Hollow Lofts' })).toBe('Cedar Hollow Lofts')
    expect(orderLoads([line({ id: 'l1', label: 'Backflow preventers' })], noFacts, TODAY)[0]?.job).toBe('')
  })
})
