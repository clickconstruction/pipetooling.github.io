import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  changeOrderDaysWords,
  changeOrderState,
  changeOrderStatusSteps,
  changeOrderWhat,
  contractChangeOrders,
  contractSumLines,
  scheduleDaysFromText,
  type ContractChangeOrderRow,
} from './contractChangeOrders'

const NOW = new Date('2026-12-08T18:00:00Z')
const BID = { agreed_value: 184500, bid_value: 180000 }

function row(over: Partial<ContractChangeOrderRow>): ContractChangeOrderRow {
  return {
    id: 'co',
    estimate_number: 300,
    title: 'Change order 1 — Cedar Hollow Phase 2',
    status: 'draft',
    total_cents: 0,
    created_at: '2026-11-10T16:00:00Z',
    sent_at: null,
    acceptor_consented_at: null,
    acceptor_printed_name: null,
    customer_email: null,
    job_ledger_id: null,
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const ON_JOB = row({
  id: 'a',
  estimate_number: 301,
  status: 'customer_accepted',
  total_cents: 624000,
  created_at: '2026-11-10T16:00:00Z',
  sent_at: '2026-11-10T17:00:00Z',
  acceptor_consented_at: '2026-11-12T15:00:00Z',
  acceptor_printed_name: 'Marla Quist',
  job_ledger_id: 'job-1',
  change_order_fields: { description_of_change: 'Add floor drains, mech room\nTwo more in the corridor.', impact_on_schedule: 'Change in contract time: 2 days added\n\nThe slab pour moves.' },
  customer_attachment_url: ' https://docs.example.com/final ',
})
const DECLINED = row({ id: 'b', estimate_number: 309, status: 'declined', total_cents: 930000, created_at: '2026-11-14T16:00:00Z', sent_at: '2026-11-14T18:00:00Z', change_order_fields: { description_of_change: 'Upgrade to tankless heaters' } })
const SENT = row({
  id: 'c',
  estimate_number: 318,
  status: 'sent',
  total_cents: 1187500,
  created_at: '2026-12-01T16:00:00Z',
  sent_at: '2026-12-01T17:00:00Z',
  customer_email: 'marla@example.com',
  created_by_name: 'Theo Marsh',
  change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing', impact_on_schedule: 'Change in contract time: 5 days added', response_requested_by: '2026-12-15' },
})
const DRAFT = row({ id: 'd', estimate_number: 322, status: 'draft', total_cents: -139000, created_at: '2026-12-06T16:00:00Z', change_order_fields: { description_of_change: 'Delete rooftop hose bibbs' } })
const SIGNED = row({ id: 'e', estimate_number: 325, status: 'customer_accepted', total_cents: 465000, created_at: '2026-12-02T16:00:00Z', sent_at: '2026-12-02T17:00:00Z', acceptor_consented_at: '2026-12-03T15:00:00Z', acceptor_printed_name: 'Marla Quist' })

describe('changeOrderState', () => {
  it('reads a signed change order with a job as on the job, and without one as signed', () => {
    expect(changeOrderState({ status: 'customer_accepted', job_ledger_id: 'j' })).toBe('on_job')
    expect(changeOrderState({ status: 'customer_accepted', job_ledger_id: null })).toBe('signed')
  })
  it('reads the other statuses, and an unknown one as a draft', () => {
    expect(changeOrderState({ status: 'sent', job_ledger_id: null })).toBe('sent')
    expect(changeOrderState({ status: 'declined', job_ledger_id: null })).toBe('declined')
    expect(changeOrderState({ status: 'superseded', job_ledger_id: null })).toBe('replaced')
    expect(changeOrderState({ status: 'draft', job_ledger_id: null })).toBe('draft')
    expect(changeOrderState({ status: 'something new', job_ledger_id: null })).toBe('draft')
    expect(changeOrderState({ status: null, job_ledger_id: null })).toBe('draft')
  })
})

describe('changeOrderWhat', () => {
  it('is the first line of the description', () => {
    expect(changeOrderWhat(ON_JOB)).toBe('Add floor drains, mech room')
  })
  it('falls back to the title, and rewrites an estimate title', () => {
    expect(changeOrderWhat({ title: 'Change order 2 — Cedar Hollow', change_order_fields: {} })).toBe('Change order 2 — Cedar Hollow')
    expect(changeOrderWhat({ title: 'Estimate for Ridgeway Builders', change_order_fields: null })).toBe('Change Order for Ridgeway Builders')
    expect(changeOrderWhat({ title: '', change_order_fields: null })).toBe('Change order')
  })
  it('cuts a long first line', () => {
    const what = changeOrderWhat({ title: null, change_order_fields: { description_of_change: 'x'.repeat(200) } })
    expect(what.length).toBe(90)
    expect(what.endsWith('…')).toBe(true)
  })
})

describe('scheduleDaysFromText', () => {
  it('reads the days the bridge wrote', () => {
    expect(scheduleDaysFromText('Change in contract time: 5 days added')).toBe(5)
    expect(scheduleDaysFromText('Change in contract time: 1 day removed\n\nWhy.')).toBe(-1)
  })
  it('answers null for no change and for words with no fact line', () => {
    expect(scheduleDaysFromText('Change in contract time: No change')).toBeNull()
    expect(scheduleDaysFromText('Adds about a week.')).toBeNull()
    expect(scheduleDaysFromText('')).toBeNull()
  })
  it('writes the days short', () => {
    expect(changeOrderDaysWords(5)).toBe('+5 days')
    expect(changeOrderDaysWords(-1)).toBe('−1 day')
  })
})

describe('contractChangeOrders', () => {
  const list = contractChangeOrders({ bid: BID, rows: [DRAFT, SENT, ON_JOB, SIGNED, DECLINED], now: NOW })

  it('numbers the change orders in the order they were written', () => {
    expect(list.lines.map((l) => [l.number, l.key])).toEqual([
      [1, 'a'],
      [2, 'b'],
      [3, 'c'],
      [4, 'e'],
      [5, 'd'],
    ])
    expect(list.savedCount).toBe(5)
  })

  it('puts what needs you first, then what waits on the customer, then what is done', () => {
    expect(list.groups.map((g) => [g.label, g.lines.map((l) => l.key)])).toEqual([
      ['Needs you', ['e', 'd']],
      ['Waiting on the customer', ['c']],
      ['Done', ['a', 'b']],
    ])
  })

  it('gives each row one next press', () => {
    const press = Object.fromEntries(list.lines.map((l) => [l.key, l.press?.label ?? null]))
    expect(press).toEqual({ a: null, b: 'Write it again', c: 'Remind', e: 'Put on job', d: 'Finish and send' })
  })

  it('draws the path for each state', () => {
    const path = Object.fromEntries(list.lines.map((l) => [l.key, l.path.join(' ')]))
    expect(path).toEqual({
      a: 'done done done done ahead',
      b: 'done dead ahead ahead ahead',
      c: 'done theirs ahead ahead ahead',
      e: 'done done ours ahead ahead',
      d: 'ours ahead ahead ahead ahead',
    })
  })

  it('says where each stands in words, with the days only when they change', () => {
    const words = Object.fromEntries(list.lines.map((l) => [l.key, `${l.stateWord} ${plainSentence(l.detail)}`.trim()]))
    expect(words).toEqual({
      a: 'On the job signed Nov 12 · +2 days',
      b: 'Declined',
      c: 'Sent Dec 1 · waiting 7 days · +5 days',
      e: 'Signed Dec 3 · not on the job yet',
      d: 'Draft written Dec 6',
    })
  })

  it('adds up the contract: only signed change orders move it, and sent ones wait', () => {
    expect(list.sum).toEqual({ originalCents: 18450000, signedCents: 1089000, signedCount: 2, nowCents: 19539000, waitingCents: 1187500, waitingCount: 1 })
    expect(contractSumLines(list.sum).map((l) => [l.label, l.cents])).toEqual([
      ['Contract', 18450000],
      ['Signed change orders (2)', 1089000],
      ['Now', 19539000],
      ['Waiting on the customer (1)', 1187500],
    ])
  })

  it('leaves the waiting line out when nothing waits, and the price now unknown with no contract price', () => {
    const none = contractChangeOrders({ bid: {}, rows: [DRAFT], now: NOW })
    expect(none.sum.nowCents).toBeNull()
    expect(contractSumLines(none.sum).map((l) => l.label)).toEqual(['Contract', 'Signed change orders (0)', 'Now'])
  })

  it('keeps the final copy link, trimmed', () => {
    expect(list.lines.find((l) => l.key === 'a')?.finalCopyUrl).toBe('https://docs.example.com/final')
    expect(list.lines.find((l) => l.key === 'c')?.finalCopyUrl).toBeNull()
  })

  it('draws a form kept on this device as a row of its own, after the saved ones', () => {
    const withDevice = contractChangeOrders({ bid: BID, rows: [ON_JOB], device: { description: 'Swap the lav faucets\nOwner pick.', netCents: 465000, savedAt: '2026-12-07T20:00:00Z' }, now: NOW })
    const device = withDevice.lines[1]
    expect(device).toMatchObject({ key: 'device', row: null, number: 2, what: 'Swap the lav faucets', stateWord: 'On this device', group: 'you', netCents: 465000 })
    expect(device?.press?.label).toBe('Keep writing')
    expect(plainSentence(device?.detail ?? '')).toBe('kept Dec 7 · not saved yet')
    expect(withDevice.savedCount).toBe(1)
    // The device draft is no part of the sum.
    expect(withDevice.sum.signedCount).toBe(1)
  })

  it('draws no device row for an untouched form', () => {
    const list2 = contractChangeOrders({ bid: BID, rows: [ON_JOB], device: { description: '  ', netCents: null, savedAt: '' }, now: NOW })
    expect(list2.lines.map((l) => l.key)).toEqual(['a'])
    expect(contractChangeOrders({ bid: BID, rows: [], device: null, now: NOW }).groups).toEqual([])
  })
})

describe('changeOrderStatusSteps', () => {
  const list = contractChangeOrders({ bid: BID, rows: [DRAFT, SENT, ON_JOB, SIGNED, DECLINED], now: NOW })
  const steps = (key: string) => changeOrderStatusSteps(list.lines.find((l) => l.key === key)!)
  const plain = (key: string) => steps(key).map((s) => `${s.heading}: ${plainSentence(s.detail)}`)

  it('a sent change order stands on Sent, and the steps ahead say what each will do', () => {
    expect(plain('c')).toEqual([
      'Written: Dec 1 by Theo Marsh · Est. 318',
      'Sent · waiting on the customer: Dec 1 to marla@example.com · respond by Dec 15',
      'Signed: The customer signs on the link. Then it can go on the job.',
      'On the job: Adds its lines to the job and its amount to the job price.',
      'Billed: Goes on a bill from the job.',
    ])
    expect(steps('c').map((s) => s.current)).toEqual([false, true, false, false, false])
    expect(steps('c').map((s) => s.tone)).toEqual(['done', 'theirs', 'ahead', 'ahead', 'ahead'])
  })

  it('a signed one stands on Signed and says no bill can carry it yet', () => {
    expect(plain('e')[2]).toBe('Signed · needs you: Dec 3 by Marla Quist · not on the job yet, so no bill can carry it')
    expect(steps('e')[2]?.current).toBe(true)
  })

  it('a draft stands on Written', () => {
    expect(plain('d')[0]).toBe('Written · needs you: Dec 6 · Est. 322 · not sent yet')
    expect(plain('d')[1]).toBe('Sent: Goes to the customer with a link to sign.')
  })

  it('one on the job says the app cannot tell a bill yet, and no step carries a press', () => {
    expect(plain('a')[3]).toBe('On the job: Its lines are on the job.')
    expect(plain('a')[4]).toBe('Billed: The app cannot tell yet whether a bill carries it. Look on the Bill tab of the job.')
    expect(steps('a').some((s) => s.current)).toBe(false)
  })

  it('a declined one stops, so the steps after it are not drawn', () => {
    expect(plain('b')).toEqual(['Written: Nov 14 · Est. 309', 'Declined: Sent Nov 14 · the customer said no'])
    expect(steps('b')[1]).toMatchObject({ tone: 'dead', current: true })
  })

  it('a form on this device says it is not saved yet', () => {
    const withDevice = contractChangeOrders({ bid: BID, rows: [], device: { description: 'Swap the lav faucets', netCents: null, savedAt: '2026-12-07T20:00:00Z' }, now: NOW })
    const first = changeOrderStatusSteps(withDevice.lines[0]!)[0]
    expect(first?.heading).toBe('Written · needs you')
    expect(plainSentence(first?.detail ?? '')).toBe('Kept on this device. It is not saved to the app yet. · not sent yet')
  })
})

describe('the one job a signed change order goes on', () => {
  const SIGNED_OFF_JOB = row({ id: 's', estimate_number: 340, status: 'customer_accepted', total_cents: 50000, acceptor_consented_at: '2026-12-03T15:00:00Z', acceptor_printed_name: 'Marla Quist' })

  it('is named on the signed row and in its status step, and on no other row', () => {
    const list = contractChangeOrders({ bid: BID, rows: [SIGNED_OFF_JOB, ON_JOB, row({ id: 'dr', estimate_number: 341 })], jobWords: 'JP2231', now: NOW })
    const signed = list.lines.find((l) => l.key === 's')!
    expect(signed.jobWords).toBe('JP2231')
    expect(plainSentence(signed.detail)).toContain('not on JP2231 yet')
    expect(plainSentence(changeOrderStatusSteps(signed)[2]!.detail)).toContain('not on JP2231 yet, so no bill can carry it')
    expect(list.lines.filter((l) => l.key !== 's').map((l) => l.jobWords)).toEqual([null, null])
  })

  it('reads as the job when the bid has no one job', () => {
    const list = contractChangeOrders({ bid: BID, rows: [SIGNED_OFF_JOB], now: NOW })
    expect(list.lines[0]!.jobWords).toBeNull()
    expect(plainSentence(list.lines[0]!.detail)).toContain('not on the job yet')
  })
})

describe('where a change order on a job stands with its bill (PR 8)', () => {
  const list = (billing: Parameters<typeof contractChangeOrders>[0]['billing']) => contractChangeOrders({ bid: BID, rows: [ON_JOB], billing, now: NOW })

  it('says nothing about a bill while the lines were not read', () => {
    const line = contractChangeOrders({ bid: BID, rows: [ON_JOB], now: NOW }).lines[0]!
    expect(line.state).toBe('on_job')
    expect(line.billing).toBeNull()
    expect(line.press).toBeNull()
    expect(line.group).toBe('done')
    expect(line.path).toEqual(['done', 'done', 'done', 'done', 'ahead'])
  })

  it('reads unknown, with no press, when no line remembers the change order', () => {
    const line = list({}).lines[0]!
    expect(line.state).toBe('on_job')
    expect(line.billing).toEqual({ kind: 'unknown' })
    expect(line.press).toBeNull()
    expect(line.group).toBe('done')
    expect(changeOrderStatusSteps(line)[4]!.detail).toMatch(/cannot tell/)
  })

  it('needs a person while its lines are on no bill: amber last step, Needs you, Bill it', () => {
    const line = list({ a: { kind: 'open', lineCount: 2, openLineIds: ['l1', 'l2'] } }).lines[0]!
    expect(line.state).toBe('on_job')
    expect(line.stateWord).toBe('On the job')
    expect(plainSentence(line.detail)).toContain('not billed yet')
    expect(line.path).toEqual(['done', 'done', 'done', 'done', 'ours'])
    expect(line.group).toBe('you')
    expect(line.press).toEqual({ kind: 'bill_it', label: 'Bill it' })
    const last = changeOrderStatusSteps(line)[4]!
    expect(last.current).toBe(true)
    expect(last.heading).toBe('Not billed yet · needs you')
    expect(plainSentence(last.detail)).toBe('Its 2 lines are on no bill yet.')
  })

  it('still offers Bill it when part of it is on a bill', () => {
    const bills = [{ id: 'b', name: 'bill 2', draft: false, paid: false }]
    const line = list({ a: { kind: 'part', lineCount: 3, openLineIds: ['l3'], bills } }).lines[0]!
    expect(plainSentence(line.detail)).toContain('2 of 3 lines on bill 2')
    expect(line.press?.kind).toBe('bill_it')
    expect(line.group).toBe('you')
  })

  it('on a draft nobody sent it still needs a person, and the press opens the bill', () => {
    const bills = [{ id: 'b', name: 'bill 2', draft: true, paid: false }]
    const line = list({ a: { kind: 'draft', lineCount: 1, bills } }).lines[0]!
    expect(line.state).toBe('on_job')
    expect(plainSentence(line.detail)).toContain('on bill 2, not sent yet')
    expect(line.group).toBe('you')
    expect(line.press).toEqual({ kind: 'open_bill', label: 'Open bill 2' })
    expect(changeOrderStatusSteps(line)[4]!.heading).toBe('On a bill nobody sent · needs you')
  })

  it('reads Billed on bill N once every line is on a bill that went out', () => {
    const bills = [{ id: 'b', name: 'bill 2', draft: false, paid: false }]
    const line = list({ a: { kind: 'billed', lineCount: 2, bills, paid: false } }).lines[0]!
    expect(line.state).toBe('billed')
    expect(`${line.stateWord} ${plainSentence(line.detail)}`).toBe('Billed on bill 2 · +2 days')
    expect(line.path).toEqual(['done', 'done', 'done', 'done', 'done'])
    expect(line.group).toBe('done')
    expect(line.press).toEqual({ kind: 'open_bill', label: 'Open bill 2' })
    const steps = changeOrderStatusSteps(line)
    expect(steps.some((s) => s.current)).toBe(false)
    expect(plainSentence(steps[4]!.detail)).toBe('Its lines are on bill 2.')
  })

  it('leaves the sum alone: a billed change order is still a signed one', () => {
    const bills = [{ id: 'b', name: 'bill 2', draft: false, paid: true }]
    const billed = list({ a: { kind: 'billed', lineCount: 2, bills, paid: true } })
    expect(billed.sum).toEqual(contractChangeOrders({ bid: BID, rows: [ON_JOB], now: NOW }).sum)
  })

  it('gives a row that is on no job no billing, whatever the read holds', () => {
    const signed = contractChangeOrders({ bid: BID, rows: [row({ id: 's', status: 'customer_accepted' })], billing: { s: { kind: 'open', lineCount: 1, openLineIds: ['x'] } }, now: NOW }).lines[0]!
    expect(signed.state).toBe('signed')
    expect(signed.billing).toBeNull()
    expect(signed.press?.kind).toBe('put_on_job')
  })
})
