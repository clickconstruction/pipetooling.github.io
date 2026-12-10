import { describe, expect, it } from 'vitest'
import {
  CHANGE_ORDER_HOLD_LATE_DAYS,
  changeOrderHoldCrewWords,
  lookAheadHoldWords,
  LET_IT_START_WORDS,
  NO_CHANGE_ORDER_HOLDS,
  REMIND_CUSTOMER_PRESS,
  canLetChangeOrderStart,
  canRemindOfChangeOrder,
  changeOrderHoldCount,
  changeOrderHoldDaysLeft,
  changeOrderHoldLate,
  changeOrderReminderStart,
  remindCustomerConfirm,
  changeOrderHeldLines,
  changeOrderHoldChoices,
  changeOrderHoldLine,
  changeOrderHoldMove,
  changeOrderHoldRows,
  changeOrderHoldWords,
  changeOrderHolds,
  changeOrderHoldsWork,
  holdsPayload,
  keepHoldsLabel,
  withChangeOrderHolds,
  type ChangeOrderHoldTables,
} from './changeOrderHolds'
import { initialGcState } from './schedule/testState'
import type { ChangeOrder, GcState } from './types'
import { plainSentence } from '../valuesInPlace'
import { plainWordsFailures } from '../plainWords'

const ID = 'fairoaksd'
const job = (s: GcState) => s.projects.find((p) => p.id === ID)!

/** A change order on the made-up job, as the board's read lays one. */
function order(number: number, status: ChangeOrder['status'], more: Partial<ChangeOrder> = {}): ChangeOrder {
  return {
    id: `co-${number}`,
    number,
    description: 'Two added hose bibs',
    reason: 'owner',
    schedule: 'none',
    packageId: 'fplumb',
    cost: 0,
    price: 0,
    status,
    sentOn: status === 'draft' ? null : '2026-09-28',
    answeredOn: status === 'signed' || status === 'declined' ? '2026-09-30' : null,
    pctDone: 0,
    ...more,
  }
}

/** Fair Oaks D on Fri Oct 2, with these change orders and what the two tables hold for them. */
function stateWith(orders: ChangeOrder[], tables: ChangeOrderHoldTables = NO_CHANGE_ORDER_HOLDS): GcState {
  const s = initialGcState()
  return withChangeOrderHolds({ ...s, projects: s.projects.map((p) => (p.id === ID ? { ...p, changeOrders: orders } : p)) }, tables)
}

const holds = (changeOrderId: string, ...lines: string[]) => lines.map((scope_item_id) => ({ change_order_id: changeOrderId, scope_item_id }))
const lift = (changeOrderId: string) => ({ change_order_id: changeOrderId, lifted_on: '2026-10-01', lifted_by_name: 'The office', reason: 'The customer said yes by phone.' })

describe('the rows of the two tables, laid over the change orders', () => {
  it('gives each change order its own lines, each once and sorted, and its lift', () => {
    const s = stateWith([order(1, 'sent'), order(2, 'draft'), order(3, 'sent')], {
      holds: [...holds('co-1', 'fplumb-4', 'fhvac-4', 'fplumb-4'), ...holds('co-3', 'fhvac-4'), ...holds('co-gone', 'fplumb-3')],
      lifts: [lift('co-3')],
    })
    const [one, two, three] = job(s).changeOrders!
    expect(one!.holds).toEqual(['fhvac-4', 'fplumb-4'])
    expect(one!.holdLift).toBeUndefined()
    expect(two!.holds).toBeUndefined()
    expect(three!.holds).toEqual(['fhvac-4'])
    expect(three!.holdLift).toEqual({ on: '2026-10-01', by: 'The office', reason: 'The customer said yes by phone.' })
  })

  it('reads again whole: a change order keeps nothing of an older read', () => {
    const first = stateWith([order(1, 'sent')], { holds: holds('co-1', 'fplumb-4'), lifts: [lift('co-1')] })
    const again = withChangeOrderHolds(first, NO_CHANGE_ORDER_HOLDS)
    expect(job(again).changeOrders![0]).not.toHaveProperty('holds')
    expect(job(again).changeOrders![0]).not.toHaveProperty('holdLift')
  })

  it('leaves a job with no change orders read as it was', () => {
    const s = initialGcState()
    expect(withChangeOrderHolds(s, { holds: holds('co-1', 'fplumb-4'), lifts: [] }).projects).toEqual(s.projects)
  })
})

describe('whether a change order holds its work', () => {
  it('holds while it is a draft or sent, with a line ticked and no lift', () => {
    expect(changeOrderHoldsWork(order(1, 'draft', { holds: ['fplumb-4'] }))).toBe(true)
    expect(changeOrderHoldsWork(order(1, 'sent', { holds: ['fplumb-4'] }))).toBe(true)
  })

  it('holds nothing once it is signed or declined: signing lifts it with no write', () => {
    expect(changeOrderHoldsWork(order(1, 'signed', { holds: ['fplumb-4'] }))).toBe(false)
    expect(changeOrderHoldsWork(order(1, 'declined', { holds: ['fplumb-4'] }))).toBe(false)
  })

  it('holds nothing with no line ticked, as a credit or a paper change', () => {
    expect(changeOrderHoldsWork(order(1, 'sent'))).toBe(false)
    expect(changeOrderHoldsWork(order(1, 'sent', { holds: [] }))).toBe(false)
  })

  it('holds nothing once the office let it start', () => {
    expect(changeOrderHoldsWork(order(1, 'sent', { holds: ['fplumb-4'], holdLift: { on: '2026-10-01', by: 'The office', reason: 'Said yes by phone.' } }))).toBe(false)
  })
})

describe('the hold’s words', () => {
  it('say whose move it is: ours on a draft, the customer’s once sent', () => {
    expect(changeOrderHoldMove(order(3, 'draft'))).toBe('ours')
    expect(changeOrderHoldMove(order(3, 'sent'))).toBe('customer')
    expect(changeOrderHoldWords(order(3, 'draft'))).toBe('change order 3, not sent yet, our move')
    expect(changeOrderHoldWords(order(3, 'sent'))).toBe("change order 3, not signed yet, the customer's move")
  })

  it('never carry a dollar figure, whatever the change order costs', () => {
    const s = stateWith([order(3, 'sent', { cost: 4200, price: 4830 })], { holds: holds('co-3', 'fplumb-4'), lifts: [] })
    const words = [...changeOrderHolds(s, job(s)).values()].map((h) => h.words).join(' ') + plainSentence(changeOrderHoldLine(s, job(s), job(s).changeOrders![0]!)!.words)
    expect(words).not.toMatch(/\$|4,?200|4,?830/)
  })
})

describe('what the chart reads', () => {
  it('is each held line with the change order’s words, the kind change_order', () => {
    const s = stateWith([order(1, 'sent'), order(2, 'draft')], { holds: [...holds('co-1', 'fplumb-4'), ...holds('co-2', 'fhvac-4')], lifts: [] })
    expect([...changeOrderHolds(s, job(s))].sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['fhvac-4', { kind: 'change_order', words: 'change order 2, not sent yet, our move', late: false }],
      ['fplumb-4', { kind: 'change_order', words: "change order 1, not signed yet, the customer's move", late: false }],
    ])
  })

  it('leaves out a signed, a declined and a let start one, whose rows stay as the record', () => {
    const s = stateWith([order(1, 'signed'), order(2, 'declined'), order(3, 'sent'), order(4, 'sent')], {
      holds: [...holds('co-1', 'fplumb-4'), ...holds('co-2', 'fhvac-4'), ...holds('co-3', 'fplumb-3'), ...holds('co-4', 'fhvac-3')],
      lifts: [lift('co-3')],
    })
    expect([...changeOrderHolds(s, job(s)).keys()]).toEqual(['fhvac-3'])
  })

  it('says a line two change orders hold once, by the lower number', () => {
    const s = stateWith([order(5, 'sent'), order(2, 'draft')], { holds: [...holds('co-5', 'fplumb-4'), ...holds('co-2', 'fplumb-4')], lifts: [] })
    const rows = changeOrderHoldRows(s, job(s))
    expect(rows.map((r) => [r.lineId, r.changeOrder.number])).toEqual([['fplumb-4', 2]])
  })

  it('is empty on a job with no change orders', () => {
    const s = initialGcState()
    expect(changeOrderHolds(s, job(s)).size).toBe(0)
  })
})

describe('the lines to tick', () => {
  it('are the job’s scope lines, the ones on the schedule soonest first with their start, work done left out', () => {
    const s = initialGcState()
    const choices = changeOrderHoldChoices(s, job(s))
    const names = choices.map((c) => c.name)
    // Plumbing's Underground and Rough in are done on Oct 2; Top out is under way and Trim is not started.
    expect(names).not.toContain('Plumbing · Underground')
    expect(names).toContain('Plumbing · Top out')
    expect(names).toContain('Plumbing · Trim')
    const starts = choices.flatMap((c) => (c.start ? [c.start] : []))
    expect(starts).toEqual([...starts].sort())
    // Every line is a scope line of this job.
    const scope = new Set(job(s).packages.flatMap((k) => k.scope.map((l) => l.id)))
    expect(choices.every((c) => scope.has(c.lineId))).toBe(true)
  })

  it('keep a done line that is ticked, so its tick can come off', () => {
    const s = initialGcState()
    expect(changeOrderHoldChoices(s, job(s), ['fplumb-1']).map((c) => c.name)).toContain('Plumbing · Underground')
  })

  it('are every scope line by name on a job with no schedule', () => {
    const s = initialGcState()
    const { schedule: _schedule, ...bare } = job(s)
    const choices = changeOrderHoldChoices(s, bare)
    expect(choices.length).toBe(bare.packages.reduce((n, k) => n + k.scope.length, 0))
    expect(choices.every((c) => c.start === null)).toBe(true)
    expect(choices.find((c) => c.lineId === 'fplumb-4')?.name).toBe('Plumbing · Trim')
  })
})

describe('the row’s words', () => {
  it('say what a sent one holds, soonest first, in the RFI row’s style', () => {
    const s = stateWith([order(1, 'sent')], { holds: holds('co-1', 'fhvac-4', 'fplumb-3'), lifts: [] })
    const co = job(s).changeOrders![0]!
    expect(changeOrderHeldLines(s, job(s), co).map((l) => l.name)).toEqual(['Plumbing · Top out', 'HVAC · Test and balance'])
    const line = changeOrderHoldLine(s, job(s), co)!
    expect(plainSentence(line.words)).toBe('Holds Plumbing · Top out, HVAC · Test and balance, starts Mon Sep 28.')
    expect(line.open).toBe(true)
    expect(line.ticked).toEqual(['fhvac-4', 'fplumb-3'])
  })

  it('say a draft or a sent one with no tick holds no work, and its ticks are open', () => {
    const s = stateWith([order(1, 'draft')])
    const line = changeOrderHoldLine(s, job(s), job(s).changeOrders![0]!)!
    expect(plainSentence(line.words)).toBe('Holds no work.')
    expect(line.open).toBe(true)
    expect(line.ticked).toEqual([])
  })

  it('say what a signed or a declined one held, closed', () => {
    const s = stateWith([order(1, 'signed'), order(2, 'declined')], { holds: [...holds('co-1', 'fplumb-4'), ...holds('co-2', 'fplumb-4')], lifts: [] })
    const [signed, declined] = job(s).changeOrders!
    expect(plainSentence(changeOrderHoldLine(s, job(s), signed!)!.words)).toBe('Held Plumbing · Trim until it was signed.')
    expect(plainSentence(changeOrderHoldLine(s, job(s), declined!)!.words)).toBe('Held Plumbing · Trim until it was declined.')
    expect(changeOrderHoldLine(s, job(s), signed!)!.open).toBe(false)
  })

  it('say a let start one held its work and the day the office let it start, closed', () => {
    const s = stateWith([order(1, 'sent')], { holds: holds('co-1', 'fplumb-4'), lifts: [lift('co-1')] })
    const line = changeOrderHoldLine(s, job(s), job(s).changeOrders![0]!)!
    expect(plainSentence(line.words)).toBe('Held Plumbing · Trim. The office let it start Oct 1.')
    expect(line.open).toBe(false)
  })

  it('say nothing of a signed or a declined one that held nothing', () => {
    const s = stateWith([order(1, 'signed'), order(2, 'declined')])
    expect(job(s).changeOrders!.map((co) => changeOrderHoldLine(s, job(s), co))).toEqual([null, null])
  })

  it('name the lines by the scope alone on a job with no schedule', () => {
    const s = stateWith([order(1, 'sent')], { holds: holds('co-1', 'fplumb-4'), lifts: [] })
    const { schedule: _schedule, ...bare } = job(s)
    expect(plainSentence(changeOrderHoldLine(s, bare, bare.changeOrders![0]!)!.words)).toBe('Holds Plumbing · Trim.')
  })
})

describe('the press that keeps the ticks', () => {
  it('names what it will hold, with its count', () => {
    expect(keepHoldsLabel(2)).toBe('Hold 2 lines')
    expect(keepHoldsLabel(1)).toBe('Hold 1 line')
    expect(keepHoldsLabel(0)).toBe('Hold no work')
  })

  it('sends each line once', () => {
    expect(holdsPayload(['fplumb-4', ' fhvac-4 ', 'fplumb-4', ''])).toEqual(['fplumb-4', 'fhvac-4'])
  })
})

describe('the days left before a hold stops a crew (PR 2)', () => {
  /** The same job on another day. */
  const on = (s: GcState, today: string): GcState => ({ ...s, today })

  it('counts to the day the soonest held line is planned to start', () => {
    // Trim and Test and balance both start Mon Nov 30; the fixture's day is Fri Oct 2.
    const s = stateWith([order(1, 'sent')], { holds: holds('co-1', 'fplumb-4', 'fhvac-4'), lifts: [] })
    const co = job(s).changeOrders![0]!
    expect(changeOrderHoldDaysLeft(s, job(s), co)).toBe(59)
    expect(changeOrderHoldLate(s, job(s), co)).toBe(false)
    const count = changeOrderHoldCount(s, job(s), co)!
    expect(plainSentence(count.words)).toBe('59 days until it stops the crew.')
    expect(count.late).toBe(false)
  })

  it('is late three days out, and says one day, today, and the days a crew has been stopped', () => {
    const s = stateWith([order(1, 'draft')], { holds: holds('co-1', 'fplumb-4'), lifts: [] })
    const read = (today: string) => {
      const at = on(s, today)
      const co = job(at).changeOrders![0]!
      return { left: changeOrderHoldDaysLeft(at, job(at), co), late: changeOrderHoldLate(at, job(at), co), words: plainSentence(changeOrderHoldCount(at, job(at), co)!.words) }
    }
    expect(CHANGE_ORDER_HOLD_LATE_DAYS).toBe(3)
    expect(read('2026-11-26')).toEqual({ left: 4, late: false, words: '4 days until it stops the crew.' })
    expect(read('2026-11-27')).toEqual({ left: 3, late: true, words: '3 days until it stops the crew.' })
    expect(read('2026-11-29')).toEqual({ left: 1, late: true, words: '1 day until it stops the crew.' })
    expect(read('2026-11-30')).toEqual({ left: 0, late: true, words: 'It stops the crew today.' })
    expect(read('2026-12-02')).toEqual({ left: -2, late: true, words: 'It has stopped the crew for 2 days.' })
  })

  it('counts work under way from its start, so a hold on it stops the crew now', () => {
    // Top out started Mon Sep 28 and is not done on Oct 2.
    const s = stateWith([order(1, 'sent')], { holds: holds('co-1', 'fplumb-3', 'fplumb-4'), lifts: [] })
    const co = job(s).changeOrders![0]!
    expect(changeOrderHoldDaysLeft(s, job(s), co)).toBe(-4)
    expect(plainSentence(changeOrderHoldCount(s, job(s), co)!.words)).toBe('It has stopped the crew for 4 days.')
  })

  it('counts nothing for one that holds no work now, or whose lines are not on the schedule', () => {
    const s = stateWith([order(1, 'sent'), order(2, 'signed'), order(3, 'draft'), order(4, 'sent')], {
      holds: [...holds('co-2', 'fplumb-4'), ...holds('co-3', 'fplumb-4'), ...holds('co-4', 'fplumb-4')],
      lifts: [lift('co-4')],
    })
    const [none, signed, draft, lifted] = job(s).changeOrders!
    expect(changeOrderHoldCount(s, job(s), none!)).toBeNull()
    expect(changeOrderHoldCount(s, job(s), signed!)).toBeNull()
    expect(changeOrderHoldCount(s, job(s), lifted!)).toBeNull()
    expect(changeOrderHoldLate(s, job(s), lifted!)).toBe(false)
    expect(changeOrderHoldCount(s, job(s), draft!)).not.toBeNull()
    // No schedule: the line has no day, so there is no count.
    const bare = { ...job(s), schedule: undefined } as unknown as ReturnType<typeof job>
    expect(changeOrderHoldCount(s, bare, draft!)).toBeNull()
  })

  it('the chart reads the hold late once it is three days out', () => {
    const s = on(stateWith([order(1, 'sent')], { holds: holds('co-1', 'fplumb-4'), lifts: [] }), '2026-11-28')
    expect(changeOrderHolds(s, job(s)).get('fplumb-4')).toEqual({ kind: 'change_order', words: "change order 1, not signed yet, the customer's move", late: true })
  })
})

describe('the two presses on the row (PR 2)', () => {
  it('Let it start is offered while it holds work, and never after it is signed, declined or let start', () => {
    const s = stateWith([order(1, 'draft'), order(2, 'sent'), order(3, 'sent'), order(4, 'signed'), order(5, 'declined'), order(6, 'sent')], {
      holds: [...holds('co-1', 'fplumb-4'), ...holds('co-2', 'fplumb-4'), ...holds('co-4', 'fplumb-4'), ...holds('co-5', 'fplumb-4'), ...holds('co-6', 'fplumb-4')],
      lifts: [lift('co-6')],
    })
    expect(job(s).changeOrders!.map((co) => canLetChangeOrderStart(co))).toEqual([true, true, false, false, false, false])
  })

  it('Remind the customer is offered on a sent one alone, since a draft is our move', () => {
    expect((['draft', 'sent', 'signed', 'declined'] as const).map((status) => canRemindOfChangeOrder({ status }))).toEqual([false, true, false, false])
    // The window shows the email's own words, and its press names the act and the person.
    const mail = { subject: 'Reminder: change order 3 for Fair Oaks waits on your signature', lines: ['Hello Elena,', 'Reply to sign it, or with any questions.'] }
    expect(remindCustomerConfirm({ number: 3 }, 'Cibolo Creek Partners', mail)).toEqual({
      title: 'Remind the customer',
      message:
        'Email Cibolo Creek Partners a reminder that change order 3 still waits on their signature?\n\nThe email will say:\n\nReminder: change order 3 for Fair Oaks waits on your signature\n\nHello Elena,\nReply to sign it, or with any questions.',
      confirmLabel: 'Send the reminder to Cibolo Creek Partners',
    })
    expect(remindCustomerConfirm({ number: 3 }, null, mail).confirmLabel).toBe('Send the reminder to the customer')
  })

  it('the reminder names the day the held work is planned for, and no day once it has started', () => {
    const s = stateWith([order(1, 'sent'), order(2, 'sent'), order(3, 'sent')], { holds: [...holds('co-1', 'fplumb-4'), ...holds('co-2', 'fplumb-3')], lifts: [] })
    const [ahead, underWay, none] = job(s).changeOrders!
    expect(changeOrderReminderStart(s, job(s), ahead!)).toBe('2026-11-30')
    expect(changeOrderReminderStart(s, job(s), underWay!)).toBeNull()
    expect(changeOrderReminderStart(s, job(s), none!)).toBeNull()
  })

  it('says its words plainly', () => {
    for (const words of [REMIND_CUSTOMER_PRESS, LET_IT_START_WORDS.press, LET_IT_START_WORDS.ask, LET_IT_START_WORDS.hint, LET_IT_START_WORDS.failed, remindCustomerConfirm({ number: 3 }, null, { subject: '', lines: [] }).message.split('\n')[0]!]) {
      expect(plainWordsFailures(words), words).toEqual([])
    }
  })
})

describe('the hold as the people at the work read it (PR 3a)', () => {
  it('names the added work and the plain order, by whose move it is', () => {
    expect(changeOrderHoldCrewWords(order(1, 'sent'))).toBe("Waits on the customer's signature: Two added hose bibs. Do not start the added work.")
    expect(changeOrderHoldCrewWords(order(1, 'draft'))).toBe('Waits on a change order we have not sent yet: Two added hose bibs. Do not start the added work.')
    expect(changeOrderHoldCrewWords(order(1, 'sent', { description: 'Move the cleanout.  ' }))).toBe("Waits on the customer's signature: Move the cleanout. Do not start the added work.")
    expect(changeOrderHoldCrewWords(order(1, 'sent', { description: ' ' }))).toBe("Waits on the customer's signature. Do not start the added work.")
    expect(changeOrderHoldCrewWords(order(1, 'sent'), 'es')).toBe('Espera la firma del cliente: Two added hose bibs. No empiece el trabajo agregado.')
    expect(changeOrderHoldCrewWords(order(1, 'draft'), 'es')).toBe('Espera una orden de cambio que aún no se envía: Two added hose bibs. No empiece el trabajo agregado.')
  })

  it('carries no dollar figure, no number of the change order and no name, whatever the change order holds beside', () => {
    // The price, the cost, the number and the schedule words are on the record. None of them may reach a trade's page.
    const co = order(47, 'sent', { cost: 1875.5, price: 2250.75, schedule: '+3 working days' })
    for (const lang of ['en', 'es'] as const) {
      const words = changeOrderHoldCrewWords(co, lang)
      expect(words).not.toMatch(/\$|\d/)
      expect(words).not.toMatch(/1875|2250|47|working days/)
    }
    const s = stateWith([co], { holds: holds('co-47', 'fplumb-4'), lifts: [] })
    const words = lookAheadHoldWords(s, job(s), 'fplumb-4')!
    expect(words).toBe("Waits on the customer's signature: Two added hose bibs. Do not start the added work.")
    // No trade partner and no customer on the board is named.
    const names = [...s.partners.map((c) => c.company), ...s.customers.map((c) => c.name)]
    expect(names.length).toBeGreaterThan(1)
    for (const name of names) expect(words).not.toContain(name)
  })

  it('says nothing for a line no unsigned change order holds now', () => {
    const s = stateWith([order(1, 'sent'), order(2, 'signed'), order(3, 'sent')], { holds: [...holds('co-1', 'fplumb-4'), ...holds('co-2', 'fhvac-4'), ...holds('co-3', 'fplumb-3')], lifts: [lift('co-3')] })
    expect(lookAheadHoldWords(s, job(s), 'fplumb-4')).not.toBeNull()
    expect(lookAheadHoldWords(s, job(s), 'fhvac-4')).toBeNull()
    expect(lookAheadHoldWords(s, job(s), 'fplumb-3')).toBeNull()
    expect(lookAheadHoldWords(s, job(s), 'fplumb-1')).toBeNull()
  })
})
