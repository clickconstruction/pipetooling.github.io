import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { billItLineIds, billName, billingByChangeOrder, billingDetailWords, billingStepWords, billsWords, changeOrderBilling, openBillLabel, type ChangeOrderLineOnJob } from './changeOrderBilling'

const line = (id: string, bill: [number, string] | null = null, estimateId = 'co-1'): ChangeOrderLineOnJob => ({
  id,
  estimateId,
  bill: bill ? { id: `bill-${bill[0]}`, sequenceOrder: bill[0], status: bill[1] } : null,
})

describe('changeOrderBilling: where a change order’s money stands', () => {
  it('reads unknown when no line remembers the change order', () => {
    expect(changeOrderBilling([])).toEqual({ kind: 'unknown' })
  })

  it('reads open while no line is on a bill, and names the lines to tick', () => {
    expect(changeOrderBilling([line('a'), line('b')])).toEqual({ kind: 'open', lineCount: 2, openLineIds: ['a', 'b'] })
  })

  it('reads part when some lines are on a bill and some are not', () => {
    const billing = changeOrderBilling([line('a', [1, 'billed']), line('b'), line('c')])
    expect(billing).toMatchObject({ kind: 'part', lineCount: 3, openLineIds: ['b', 'c'] })
    expect(billing.kind === 'part' && billing.bills.map((b) => b.name)).toEqual(['bill 2'])
  })

  it('reads draft when every line is on a bill and one of the bills was never sent', () => {
    expect(changeOrderBilling([line('a', [0, 'billed']), line('b', [2, 'ready_to_bill'])])).toMatchObject({ kind: 'draft', lineCount: 2 })
  })

  it('reads billed once every line is on a bill that went out, and paid only when every bill is paid', () => {
    expect(changeOrderBilling([line('a', [1, 'billed']), line('b', [1, 'billed'])])).toMatchObject({ kind: 'billed', paid: false })
    expect(changeOrderBilling([line('a', [1, 'paid']), line('b', [2, 'billed'])])).toMatchObject({ kind: 'billed', paid: false })
    expect(changeOrderBilling([line('a', [1, 'paid']), line('b', [2, 'paid'])])).toMatchObject({ kind: 'billed', paid: true })
  })

  it('names each bill once, in the job’s order', () => {
    const billing = changeOrderBilling([line('a', [3, 'billed']), line('b', [1, 'paid']), line('c', [3, 'billed'])])
    expect(billing.kind === 'billed' && billing.bills.map((b) => b.name)).toEqual(['bill 2', 'bill 4'])
  })
})

describe('billingByChangeOrder', () => {
  it('sorts the lines by the change order each remembers', () => {
    const by = billingByChangeOrder([line('a', null, 'co-1'), line('b', [0, 'billed'], 'co-2'), line('c', null, 'co-1')])
    expect(by['co-1']).toEqual({ kind: 'open', lineCount: 2, openLineIds: ['a', 'c'] })
    expect(by['co-2']).toMatchObject({ kind: 'billed' })
    expect(by['co-3']).toBeUndefined()
  })
})

describe('the words', () => {
  const text = (s: string) => plainSentence(s)

  it('names a bill by its order plus one, as the Bill tab does', () => {
    expect(billName(0)).toBe('bill 1')
    expect(billName(4)).toBe('bill 5')
    expect(billName(null)).toBe('a bill')
  })

  it('joins bills as a person would say them', () => {
    const ref = (n: number) => ({ id: `b${n}`, name: `bill ${n}`, draft: false, paid: false })
    expect(text(billsWords([ref(2)]))).toBe('bill 2')
    expect(text(billsWords([ref(2), ref(3)]))).toBe('bills 2 and 3')
    expect(text(billsWords([ref(1), ref(2), ref(4)]))).toBe('bills 1, 2 and 4')
    expect(billsWords([{ id: 'x', name: 'a bill', draft: false, paid: false }])).toBe('a bill')
  })

  it('says where a row on a job stands', () => {
    expect(billingDetailWords({ kind: 'unknown' })).toBe('')
    expect(billingDetailWords(changeOrderBilling([line('a')]))).toBe('not billed yet')
    expect(text(billingDetailWords(changeOrderBilling([line('a', [1, 'billed']), line('b'), line('c')])))).toBe('1 of 3 lines on bill 2')
    expect(text(billingDetailWords(changeOrderBilling([line('a', [1, 'ready_to_bill'])])))).toBe('on bill 2, not sent yet')
    expect(text(billingDetailWords(changeOrderBilling([line('a', [1, 'billed'])])))).toBe('on bill 2')
    expect(text(billingDetailWords(changeOrderBilling([line('a', [1, 'paid'])])))).toBe('on bill 2 · paid')
  })

  it('says it on the status window’s last step', () => {
    expect(billingStepWords({ kind: 'unknown' })).toMatch(/cannot tell/)
    expect(text(billingStepWords(changeOrderBilling([line('a')])))).toBe('Its line is on no bill yet.')
    expect(text(billingStepWords(changeOrderBilling([line('a'), line('b')])))).toBe('Its 2 lines are on no bill yet.')
    expect(text(billingStepWords(changeOrderBilling([line('a', [1, 'billed']), line('b')])))).toBe('1 of 2 lines on bill 2. 1 line is on no bill yet.')
    expect(text(billingStepWords(changeOrderBilling([line('a', [0, 'ready_to_bill'])])))).toBe('Its lines are on bill 1, and that bill has not gone to the customer.')
    expect(text(billingStepWords(changeOrderBilling([line('a', [0, 'paid'])])))).toBe('Its lines are on bill 1, and the customer paid.')
  })

  it('ticks only the lines on no bill for Bill it', () => {
    expect(billItLineIds(changeOrderBilling([line('a', [1, 'billed']), line('b'), line('c')]))).toEqual(['b', 'c'])
    expect(billItLineIds(changeOrderBilling([line('a', [1, 'billed'])]))).toEqual([])
    expect(billItLineIds(null)).toEqual([])
  })

  it('names the door to the bill', () => {
    expect(openBillLabel(changeOrderBilling([line('a', [1, 'billed'])]))).toBe('Open bill 2')
    expect(openBillLabel(changeOrderBilling([line('a', [1, 'billed']), line('b', [2, 'billed'])]))).toBe('Open the bills')
  })
})
