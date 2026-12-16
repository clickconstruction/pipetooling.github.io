import { describe, expect, it } from 'vitest'
import { initialGcState } from '../gc/schedule/testState'
import { waitRows } from '../gc/schedule/waits'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import {
  arrivalAt,
  arrivalHour,
  arrivalOnDay,
  arrivalWords,
  arrivesTodayPart,
  arrivingToday,
  CALL_THE_REP,
  deliveriesByDay,
  deliveryRow,
  loadDayWrite,
  loadFromWaitRow,
  loadNeededBy,
  loadsNeedingACall,
  loadStanding,
  namesNoSupplier,
  NEEDS_A_CALL,
  NO_SUPPLIER_NAMED,
  nextWorkingDay,
  NO_DAY_YET,
  repPress,
  type DeliveryLoad,
} from './deliveriesByDay'

/** The mock-up's day: Tue Dec 8 2026. Every name and place is made up. */
const TODAY = '2026-12-08'

function load(over: Partial<DeliveryLoad> & { id: string }): DeliveryLoad {
  return { source: 'wait', title: 'Cast iron, level 2', job: 'Cedar Hollow Lofts', jobId: 'job-cedar', projectId: null, lineIds: [], from: 'Larkspur Supply', orderedOn: '2026-12-01', expectedOn: TODAY, shippedOn: null, arrival: null, holds: [], rep: null, ...over }
}

const plain = (s: string) => plainSentence(s)

describe('tomorrow is the next working day', () => {
  it('skips the weekend', () => {
    expect(nextWorkingDay('2026-12-08')).toBe('2026-12-09')
    expect(nextWorkingDay('2026-12-11')).toBe('2026-12-14')
    expect(nextWorkingDay('2026-12-12')).toBe('2026-12-14')
    expect(nextWorkingDay('2026-12-13')).toBe('2026-12-14')
  })
})

describe('where a load stands (the card\'s call 4)', () => {
  const holdsTomorrow = [{ name: 'Rough-in, level 2', start: '2026-12-09' }]

  it('due today, not in, and work starts tomorrow: it needs a call', () => {
    expect(loadStanding(load({ id: 'a', holds: holdsTomorrow }), TODAY)).toBe('call')
  })

  it('due today with nothing waiting on it tomorrow is only due', () => {
    expect(loadStanding(load({ id: 'a' }), TODAY)).toBe('due')
    expect(loadStanding(load({ id: 'a', holds: [{ name: 'Trim', start: '2026-12-10' }] }), TODAY)).toBe('due')
  })

  it('work that starts today, or was to start already, counts as much as tomorrow', () => {
    expect(loadStanding(load({ id: 'a', holds: [{ name: 'Rough-in', start: TODAY }] }), TODAY)).toBe('call')
    expect(loadStanding(load({ id: 'a', holds: [{ name: 'Rough-in', start: '2026-12-04' }] }), TODAY)).toBe('call')
  })

  it('a Friday load that holds Monday\'s work needs its call on the Friday', () => {
    const friday = '2026-12-11'
    expect(loadStanding(load({ id: 'a', expectedOn: friday, holds: [{ name: 'Rough-in', start: '2026-12-14' }] }), friday)).toBe('call')
    expect(loadStanding(load({ id: 'a', expectedOn: friday, holds: [{ name: 'Rough-in', start: '2026-12-12' }] }), friday)).toBe('call')
    expect(loadStanding(load({ id: 'a', expectedOn: friday, holds: [{ name: 'Rough-in', start: '2026-12-15' }] }), friday)).toBe('due')
  })

  it('a day that passed with nothing in is late, whatever it holds', () => {
    expect(loadStanding(load({ id: 'a', expectedOn: '2026-12-05' }), TODAY)).toBe('call')
  })

  it('a later day is coming, and no day is no day', () => {
    expect(loadStanding(load({ id: 'a', expectedOn: '2026-12-10' }), TODAY)).toBe('coming')
    expect(loadStanding(load({ id: 'a', expectedOn: null }), TODAY)).toBe('noDay')
  })

  it('a load that came stays for the day it came', () => {
    expect(loadStanding(load({ id: 'a', arrival: arrivalOnDay(TODAY) }), TODAY)).toBe('in')
    expect(loadStanding(load({ id: 'a', arrival: arrivalOnDay('2026-12-07') }), TODAY)).toBeNull()
    expect(deliveryRow(load({ id: 'a', arrival: arrivalOnDay('2026-12-07') }), TODAY)).toBeNull()
  })

  it('the day the work needs it is the first start it holds', () => {
    expect(loadNeededBy(load({ id: 'a' }))).toBeNull()
    expect(loadNeededBy(load({ id: 'a', holds: [{ name: 'Trim', start: '2026-12-20' }, { name: 'Rough-in', start: '2026-12-12' }] }))).toBe('2026-12-12')
  })
})

describe('what an arrival says', () => {
  it('reads the hour in the company\'s time zone', () => {
    const a = arrivalAt('2026-12-08T15:15:00Z', 'all')
    expect(a.on).toBe(TODAY)
    expect(arrivalHour(a)).toBe('9:15 am')
    expect(plain(arrivalWords(a))).toBe('In 9:15 am · all of it')
  })

  it('a late evening press falls on the company\'s day, not the instant\'s', () => {
    expect(arrivalAt('2026-12-09T03:30:00Z', 'all').on).toBe(TODAY)
  })

  it('says what is missing, or that some is', () => {
    expect(plain(arrivalWords(arrivalAt('2026-12-08T17:40:00Z', 'short', '2 boxes')))).toBe('In 11:40 am · short 2 boxes')
    expect(plain(arrivalWords(arrivalAt('2026-12-08T17:40:00Z', 'short', '  ')))).toBe('In 11:40 am · some is missing')
  })

  it('a load said to be all here keeps no missing words', () => {
    expect(arrivalAt('2026-12-08T17:40:00Z', 'all', '2 boxes').missing).toBeNull()
  })

  it('a wait\'s own step keeps the day alone', () => {
    expect(arrivalHour(arrivalOnDay(TODAY))).toBe('')
    expect(arrivalWords(arrivalOnDay(TODAY))).toBe('In')
  })

  it('marks the hour and the missing words as values', () => {
    expect(sentenceParts(arrivalWords(arrivalAt('2026-12-08T17:40:00Z', 'short', '2 boxes')))).toEqual(['In ', { kind: 'time', text: '11:40 am' }, ' · short ', { kind: 'missing', text: '2 boxes' }])
  })
})

describe('the list, as the mock-up draws it', () => {
  const loads: DeliveryLoad[] = [
    load({ id: 'wait:roof', title: 'Rooftop units', expectedOn: '2026-12-10', shippedOn: '2026-12-07', holds: [{ name: 'Set rooftop units', start: '2026-12-12' }] }),
    load({ id: 'order:backflow', source: 'order', title: 'Backflow preventers', job: '', jobId: null, orderedOn: '2026-12-03', expectedOn: null }),
    load({ id: 'order:copper', source: 'order', title: 'Copper, 3/4"', job: '88 Tamarack Ct', jobId: 'job-tam', arrival: arrivalAt('2026-12-08T17:40:00Z', 'short', '2 boxes') }),
    load({ id: 'order:heaters', source: 'order', title: 'Water heaters, 6', job: '412 Larkspur Ln', jobId: 'job-lark', arrival: arrivalAt('2026-12-08T15:15:00Z', 'all') }),
    load({ id: 'wait:iron', holds: [{ name: 'Rough-in, level 2', start: '2026-12-09' }] }),
    load({ id: 'wait:old', title: 'Floor drains', arrival: arrivalOnDay('2026-12-01') }),
  ]
  const sections = deliveriesByDay(loads, TODAY)

  it('Needs a call, then today, then each day, then No day yet', () => {
    expect(sections.map((s) => [s.key, s.heading, s.rows.length])).toEqual([
      ['call', NEEDS_A_CALL, 1],
      ['today', 'Today, Tue Dec 8', 2],
      ['day:2026-12-10', 'Thu Dec 10', 1],
      ['noDay', NO_DAY_YET, 1],
    ])
  })

  it('the late one that holds tomorrow\'s work is first, with the call beside it', () => {
    const row = sections[0]?.rows[0]
    expect(row?.load.id).toBe('wait:iron')
    expect(row?.status).toBe('due today, not in')
    expect(plain(row?.detail ?? '')).toBe('Cedar Hollow Lofts · Rough-in, level 2 starts tomorrow and cannot without it')
    expect(row?.press).toBe('callRep')
    expect(row?.holdsNextWork).toBe(true)
  })

  it('today lists what came in the order it came, each with its hour', () => {
    expect(sections[1]?.rows.map((r) => [r.load.title, plain(r.status), plain(r.detail)])).toEqual([
      ['Water heaters, 6', 'In 9:15 am · all of it', '412 Larkspur Ln'],
      ['Copper, 3/4"', 'In 11:40 am · short 2 boxes', '88 Tamarack Ct'],
    ])
  })

  it('a later day says the day the work needs it', () => {
    const row = sections[2]?.rows[0]
    expect(row?.status).toBe('Shipped')
    expect(plain(row?.detail ?? '')).toBe('Cedar Hollow Lofts · needed Dec 12')
    expect(row?.press).toBeNull()
  })

  it('no day yet says when the order went, with Set the day', () => {
    const row = sections[3]?.rows[0]
    expect(plain(row?.detail ?? '')).toBe('Purchase order sent Dec 3')
    expect(row?.press).toBe('setDay')
  })

  it('a load that came last week is not drawn', () => {
    expect(sections.flatMap((s) => s.rows).some((r) => r.load.id === 'wait:old')).toBe(false)
  })

  it('no load is no section at all', () => {
    expect(deliveriesByDay([], TODAY)).toEqual([])
    expect(deliveriesByDay([load({ id: 'a', arrival: arrivalOnDay('2026-12-01') })], TODAY)).toEqual([])
  })
})

describe('the order inside a section', () => {
  it('Needs a call leads with what holds the next work, by the day the work starts, then the longest overdue', () => {
    const rows = loadsNeedingACall(
      [
        load({ id: 'late-3', title: 'Hangers', expectedOn: '2026-12-05' }),
        load({ id: 'late-7', title: 'Sleeves', expectedOn: '2026-12-01' }),
        load({ id: 'holds-tomorrow', title: 'Cast iron', holds: [{ name: 'Rough-in', start: '2026-12-09' }] }),
        load({ id: 'holds-today', title: 'Copper', expectedOn: '2026-12-07', holds: [{ name: 'Top out', start: TODAY }] }),
        load({ id: 'holds-later', title: 'Tubs', expectedOn: '2026-12-04', holds: [{ name: 'Set tubs', start: '2026-12-18' }] }),
      ],
      TODAY,
    )
    expect(rows.map((r) => r.load.id)).toEqual(['holds-today', 'holds-tomorrow', 'late-7', 'holds-later', 'late-3'])
  })

  it('today lists what is still due above what came', () => {
    const rows = deliveriesByDay([load({ id: 'in', title: 'A', arrival: arrivalAt('2026-12-08T15:00:00Z', 'all') }), load({ id: 'due', title: 'Z', shippedOn: '2026-12-07' })], TODAY)[0]?.rows ?? []
    expect(rows.map((r) => [r.load.id, plain(r.status)])).toEqual([
      ['due', 'due today · Shipped'],
      ['in', 'In 9:00 am · all of it'],
    ])
  })

  it('a day lists its loads by job, then by name', () => {
    const rows = deliveriesByDay([load({ id: '1', job: 'Tamarack', title: 'B', expectedOn: '2026-12-10' }), load({ id: '2', job: 'Cedar', title: 'Z', expectedOn: '2026-12-10' }), load({ id: '3', job: 'Cedar', title: 'A', expectedOn: '2026-12-10' })], TODAY)[0]?.rows ?? []
    expect(rows.map((r) => r.load.id)).toEqual(['3', '2', '1'])
  })

  it('No day yet lists the oldest order first, and what was never ordered last', () => {
    const rows = deliveriesByDay([load({ id: 'none', expectedOn: null, orderedOn: null }), load({ id: 'new', expectedOn: null, orderedOn: '2026-12-06' }), load({ id: 'old', expectedOn: null, orderedOn: '2026-11-20' })], TODAY)[0]?.rows ?? []
    expect(rows.map((r) => [r.load.id, plain(r.detail)])).toEqual([
      ['old', 'Cedar Hollow Lofts · Ordered Nov 20'],
      ['new', 'Cedar Hollow Lofts · Ordered Dec 6'],
      ['none', 'Cedar Hollow Lofts · Not ordered yet'],
    ])
  })
})

describe('the words on a row', () => {
  it('an overdue load names its day', () => {
    const row = deliveryRow(load({ id: 'a', expectedOn: '2026-12-05' }), TODAY)
    expect(plain(row?.status ?? '')).toBe('due Dec 5, not in')
    expect(plain(row?.detail ?? '')).toBe('Cedar Hollow Lofts')
    expect(row?.holdsNextWork).toBe(false)
  })

  it('an overdue load says what waits on it and when that starts', () => {
    const later = deliveryRow(load({ id: 'a', expectedOn: '2026-12-05', holds: [{ name: 'Set tubs', start: '2026-12-18' }] }), TODAY)
    expect(plain(later?.detail ?? '')).toBe('Cedar Hollow Lofts · Set tubs starts Fri Dec 18 and cannot without it')
    const past = deliveryRow(load({ id: 'a', expectedOn: '2026-12-05', holds: [{ name: 'Set tubs', start: '2026-12-07' }, { name: 'Trim', start: '2026-12-20' }] }), TODAY)
    expect(plain(past?.detail ?? '')).toBe('Cedar Hollow Lofts · Set tubs was to start Dec 7 and cannot without it, and 1 more waits')
    const today = deliveryRow(load({ id: 'a', holds: [{ name: 'Top out', start: TODAY }] }), TODAY)
    expect(plain(today?.detail ?? '')).toBe('Cedar Hollow Lofts · Top out starts today and cannot without it')
  })

  it('a load due after its work starts says how far behind it comes, and stays on its day', () => {
    const row = deliveryRow(load({ id: 'a', expectedOn: '2026-12-20', holds: [{ name: 'Set rooftop units', start: '2026-12-12' }] }), TODAY)
    expect(row?.standing).toBe('coming')
    expect(row?.daysBehind).toBe(8)
    expect(plain(row?.detail ?? '')).toBe('Cedar Hollow Lofts · needed Dec 12, 8 days before it comes')
  })

  it('a load not ordered yet says so on its day', () => {
    expect(deliveryRow(load({ id: 'a', expectedOn: '2026-12-10', orderedOn: null }), TODAY)?.status).toBe('Not ordered yet')
    expect(deliveryRow(load({ id: 'a', expectedOn: '2026-12-10' }), TODAY)?.status).toBe('')
  })

  it('marks the job, the work and the day as values', () => {
    const row = deliveryRow(load({ id: 'a', holds: [{ name: 'Rough-in, level 2', start: '2026-12-09' }] }), TODAY)
    expect(sentenceParts(row?.detail ?? '')).toEqual([{ kind: 'job', text: 'Cedar Hollow Lofts' }, ' · ', { kind: 'work', text: 'Rough-in, level 2' }, ' starts tomorrow and cannot without it'])
  })
})

describe('the Job Mode card\'s part', () => {
  const loads = [
    load({ id: '1', title: 'Copper, 2 pallets' }),
    load({ id: '2', title: 'Cast iron', arrival: arrivalOnDay(TODAY) }),
    load({ id: '3', title: 'Hangers', expectedOn: '2026-12-10' }),
    load({ id: '4', title: 'Tubs', jobId: 'job-other' }),
    load({ id: '5', title: 'Sleeves', expectedOn: '2026-12-05' }),
    load({ id: '6', title: 'Drains', expectedOn: null }),
  ]

  it('counts one job\'s loads due today and not in, the overdue ones first', () => {
    expect(arrivingToday(loads, 'job-cedar', TODAY).map((l) => l.id)).toEqual(['5', '1'])
    expect(arrivingToday(loads, 'job-none', TODAY)).toEqual([])
  })

  it('says it in the line\'s words, or nothing', () => {
    expect(arrivesTodayPart(1)).toBe('1 load arrives today')
    expect(arrivesTodayPart(3)).toBe('3 loads arrive today')
    expect(arrivesTodayPart(0)).toBeNull()
    expect(arrivesTodayPart(Number.NaN)).toBeNull()
  })
})

describe('Call the rep', () => {
  it('calls the rep on file', () => {
    expect(repPress(load({ id: 'a', rep: { name: 'Dana Whitlow', phone: '(512) 555-0142' } }))).toEqual({ kind: 'call', label: CALL_THE_REP, href: 'tel:+15125550142', who: 'Dana Whitlow at Larkspur Supply' })
  })

  it('says so where none is on file', () => {
    expect(repPress(load({ id: 'a' }))).toEqual({ kind: 'none', words: 'No rep is on file for Larkspur Supply.', door: 'supplyHouses' })
    expect(repPress(load({ id: 'a', source: 'order', from: ' ', rep: { name: 'Dana Whitlow', phone: '' } }))).toEqual({ kind: 'none', words: 'No rep is on file.', door: 'supplyHouses' })
  })

  it('a wait that names no supplier says so and points at its schedule, never at a house of that name (finding 1086)', () => {
    expect(namesNoSupplier('The supplier')).toBe(true)
    expect(namesNoSupplier(' the supplier ')).toBe(true)
    expect(namesNoSupplier('')).toBe(true)
    expect(namesNoSupplier('Larkspur Supply')).toBe(false)
    expect(repPress(load({ id: 'a', source: 'wait', from: '' }))).toEqual({ kind: 'none', words: NO_SUPPLIER_NAMED, door: 'schedule' })
    expect(repPress(load({ id: 'a', source: 'order', from: '' }))).toEqual({ kind: 'none', words: 'No rep is on file.', door: 'supplyHouses' })
  })
})

describe('a delivery wait on a GC project\'s schedule as a load', () => {
  /** The made-up job of `testState.ts`: today Fri Oct 2 2026, the rooftop units expected Oct 20, their work starts Oct 12. */
  const state = initialGcState()
  const project = state.projects.find((p) => p.id === 'fairoaksd')!
  const rows = waitRows(state, project)

  it('takes the delivery and leaves the decision and the utility', () => {
    const loads = rows.flatMap((r) => loadFromWaitRow(r, project) ?? [])
    expect(loads.map((l) => [l.id.startsWith('wait:'), l.title, l.projectId, l.job])).toEqual([[true, 'Rooftop units', 'fairoaksd', project.name]])
    // The job is the ledger's, never the GC project: none until the project names its billing job (PR 2).
    expect(loads.map((l) => [l.jobId, l.lineIds])).toEqual([[null, []]])
    expect(rows.flatMap((r) => loadFromWaitRow(r, { ...project, billingJobId: 'job-fair-oaks' }) ?? []).map((l) => l.jobId)).toEqual(['job-fair-oaks'])
  })

  it('reads on the list as coming, eight days behind its work', () => {
    const loads = rows.flatMap((r) => loadFromWaitRow(r, project) ?? [])
    const sections = deliveriesByDay(loads, state.today)
    expect(sections.map((s) => s.key)).toEqual(['day:2026-10-20'])
    const row = sections[0]?.rows[0]
    expect(row?.neededBy).toBe('2026-10-12')
    expect(row?.daysBehind).toBe(8)
    expect(plain(row?.detail ?? '')).toBe(`${project.name} · needed Oct 12, 8 days before it comes`)
  })

  it('a wait whose From was left blank carries no supplier (finding 1086)', () => {
    const row = rows.find((r) => r.wait.kind === 'delivery')!
    expect(loadFromWaitRow({ ...row, wait: { ...row.wait, who: 'The supplier' } }, project)?.from).toBe('')
    expect(loadFromWaitRow({ ...row, wait: { ...row.wait, who: 'Larkspur Supply' } }, project)?.from).toBe('Larkspur Supply')
  })

  it('a wait pressed On site is in for that day alone', () => {
    const row = rows.find((r) => r.wait.kind === 'delivery')!
    const inToday = loadFromWaitRow({ ...row, wait: { ...row.wait, doneOn: state.today } }, project)
    expect(inToday && deliveryRow(inToday, state.today)?.status).toBe('In')
    expect(inToday && deliveryRow(inToday, '2026-10-03')).toBeNull()
  })
})

describe('what Set the day writes (PR 2)', () => {
  it('a wait: its expected day, on its project', () => {
    expect(loadDayWrite(load({ id: 'wait:w1', projectId: 'p1' }), '2026-12-11')).toEqual({ kind: 'wait', projectId: 'p1', waitId: 'w1', on: '2026-12-11' })
  })

  it('an order: every line of the load', () => {
    expect(loadDayWrite(load({ id: 'order:l1', source: 'order', lineIds: ['l1', 'l2'] }), '2026-12-11')).toEqual({ kind: 'order', lineIds: ['l1', 'l2'], on: '2026-12-11' })
  })

  it('nothing to write to, or a day that is not one: no write', () => {
    expect(loadDayWrite(load({ id: 'wait:w1' }), '2026-12-11')).toBeNull()
    expect(loadDayWrite(load({ id: 'order:l1', source: 'order' }), '2026-12-11')).toBeNull()
    expect(loadDayWrite(load({ id: 'wait:w1', projectId: 'p1' }), 'soon')).toBeNull()
  })
})
