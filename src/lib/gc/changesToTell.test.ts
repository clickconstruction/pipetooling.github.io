/**
 * The trade's side of a change on a job (punch list #494, PR 5): which companies a signed change order and an answered
 * RFI are told to, which are not told yet, what a company has not pressed We saw it on, and the office's count. Run on
 * the schedule's test job, Fair Oaks D, where Summit Roofing has the roof and Cool Breeze Mechanical the rooftop
 * units. Every name is made up.
 */
import { describe, expect, it } from 'vitest'
import {
  changedSince,
  changeOrderCompanies,
  changesNotTold,
  changesToTell,
  changeTellsPayload,
  COMPANY_CHANGE_KINDS,
  COMPANY_CHANGE_RECEIPT_COLUMNS,
  companiesToldLine,
  companiesToldOrNot,
  NOT_TOLD_YET,
  companyChangeReceiptFromRow,
  companyChangeReceiptsFromRows,
  rfiCompanies,
  type CompanyChangeReceipt,
} from './changesToTell'
import { initialGcState } from './schedule/testState'
import type { ChangeOrder, GcProject, GcState, Rfi } from './types'

const job = (s: GcState) => s.projects.find((p) => p.id === 'fairoaksd')!
const companyId = (s: GcState, company: string) => s.partners.find((p) => p.company === company)!.id
/** The trade awarded to a company on the job. */
const packageOf = (s: GcState, p: GcProject, company: string) => p.packages.find((k) => k.invites.some((i) => i.id === k.awardedInviteId && i.partnerId === companyId(s, company)))!
/** A line of the schedule on a company's trade. */
const lineOf = (s: GcState, p: GcProject, company: string) => p.schedule!.activities.find((a) => a.packageId === packageOf(s, p, company).id && !a.inspection)!.lineId

function changeOrder(over: Partial<ChangeOrder> & Pick<ChangeOrder, 'id' | 'number' | 'packageId'>): ChangeOrder {
  return { description: 'Add two roof drains', reason: 'owner', schedule: 'none', cost: 1800, price: 1980, status: 'signed', sentOn: '2026-12-01', answeredOn: '2026-12-03', pctDone: 0, tradeChange: { status: 'sent', sentOn: '2026-12-04', signedOn: null, sovLineId: 'line-co' }, ...over }
}

function rfi(over: Partial<Rfi> & Pick<Rfi, 'id' | 'number'>): Rfi {
  return { question: 'Which curb at the rooftop units', sheets: [], packageId: null, partnerId: null, askedOn: '2026-12-01', holds: [], neededDays: 3, sentToArchitectOn: null, answer: { on: '2026-12-05', text: 'The 14 inch curb on M-201', by: 'us', impact: 'none', cost: 0, days: 0 }, changeOrderId: null, ...over }
}

/** The job with two change orders and three RFIs on it. */
function withChanges(s: GcState): GcProject {
  const p = job(s)
  const roof = packageOf(s, p, 'Summit Roofing').id
  return {
    ...p,
    changeOrders: [
      changeOrder({ id: 'co-2', number: 2, packageId: roof, description: 'Thicker membrane at the parapet.' }),
      changeOrder({ id: 'co-1', number: 1, packageId: roof }),
      // Signed and never sent to its trade, and one the owner has not signed.
      changeOrder({ id: 'co-3', number: 3, packageId: roof, tradeChange: undefined }),
      changeOrder({ id: 'co-4', number: 4, packageId: roof, status: 'sent', answeredOn: null }),
    ],
    rfis: [
      // Summit asked, and the answer holds Cool Breeze's work.
      rfi({ id: 'rfi-1', number: 1, partnerId: companyId(s, 'Summit Roofing'), holds: [lineOf(s, p, 'Cool Breeze Mechanical')] }),
      // Our own question that holds nothing, and one still open.
      rfi({ id: 'rfi-2', number: 2 }),
      rfi({ id: 'rfi-3', number: 3, partnerId: companyId(s, 'Summit Roofing'), answer: null }),
    ],
  }
}

const receipt = (s: GcState, over: Partial<CompanyChangeReceipt> & Pick<CompanyChangeReceipt, 'id' | 'kind' | 'changeId'>, company = 'Summit Roofing'): CompanyChangeReceipt => ({ projectId: 'fairoaksd', companyId: companyId(s, company), toldOn: '2026-12-09', seenAt: null, ...over })

describe('a row of the record', () => {
  it('reads as the screens use it, and a row it does not know is left out', () => {
    const row = { id: 'r1', project_id: 'p1', company_id: 'c1', change_kind: 'rfi_answered', change_id: 'x1', told_on: '2026-12-09', seen_at: null }
    expect(companyChangeReceiptFromRow(row)).toEqual({ id: 'r1', projectId: 'p1', companyId: 'c1', kind: 'rfi_answered', changeId: 'x1', toldOn: '2026-12-09', seenAt: null })
    expect(companyChangeReceiptFromRow({ ...row, seen_at: '2026-12-09T20:00:00Z' })?.seenAt).toBe('2026-12-09T20:00:00Z')
    expect(companyChangeReceiptFromRow({ ...row, change_kind: 'day_moved' })).toBeNull()
    expect(companyChangeReceiptFromRow({ ...row, company_id: null })).toBeNull()
    expect(companyChangeReceiptFromRow(null)).toBeNull()
    expect(companyChangeReceiptsFromRows([row, { nope: true }, null])).toHaveLength(1)
    expect(companyChangeReceiptsFromRows(null)).toEqual([])
  })

  it('names the kinds and the columns the table has', () => {
    expect(COMPANY_CHANGE_KINDS).toEqual(['change_order_signed', 'rfi_answered'])
    expect(COMPANY_CHANGE_RECEIPT_COLUMNS).toBe('id, project_id, company_id, change_kind, change_id, told_on, seen_at')
  })
})

describe('who a change is told to', () => {
  it('tells a change order to the company it was sent to, once the owner signed it', () => {
    const s = initialGcState()
    const p = withChanges(s)
    const co = (id: string) => p.changeOrders!.find((c) => c.id === id)!
    expect(changeOrderCompanies(s, p, co('co-1')).map((c) => c.company)).toEqual(['Summit Roofing'])
    expect(changeOrderCompanies(s, p, co('co-3'))).toEqual([])
    expect(changeOrderCompanies(s, p, co('co-4'))).toEqual([])
    expect(changeOrderCompanies(s, p, { ...co('co-1'), packageId: null })).toEqual([])
  })

  it('tells an answered RFI to the company that asked and the companies whose work it held', () => {
    const s = initialGcState()
    const p = withChanges(s)
    const q = (id: string) => p.rfis!.find((r) => r.id === id)!
    expect(rfiCompanies(s, p, q('rfi-1')).map((c) => c.company)).toEqual(['Summit Roofing', 'Cool Breeze Mechanical'])
    expect(rfiCompanies(s, p, q('rfi-2'))).toEqual([])
    expect(rfiCompanies(s, p, q('rfi-3'))).toEqual([])
    // The asker's own held work names it once.
    expect(rfiCompanies(s, p, { ...q('rfi-1'), holds: [lineOf(s, p, 'Summit Roofing')] }).map((c) => c.company)).toEqual(['Summit Roofing'])
  })

  it('lists each company with its changes, change orders by number and then RFIs', () => {
    const s = initialGcState()
    const all = changesToTell(s, withChanges(s))
    expect(all.map((c) => [c.partner.company, c.changes.map((x) => x.label)])).toEqual([
      ['Summit Roofing', ['Change order 1', 'Change order 2', 'RFI-001']],
      ['Cool Breeze Mechanical', ['RFI-001']],
    ])
    expect(all[0]?.changes.map((x) => x.words)).toEqual([
      'Add two roof drains.',
      'Thicker membrane at the parapet.',
      'Which curb at the rooftop units. The 14 inch curb on M-201.',
    ])
    expect(changesToTell(s, { ...job(s), changeOrders: [], rfis: [] })).toEqual([])
  })
})

describe('who is not told yet', () => {
  it('leaves out a change a company has a receipt for, and a company with nothing left', () => {
    const s = initialGcState()
    const p = withChanges(s)
    const receipts = [
      receipt(s, { id: 'r1', kind: 'change_order_signed', changeId: 'co-1' }),
      receipt(s, { id: 'r2', kind: 'rfi_answered', changeId: 'rfi-1' }, 'Cool Breeze Mechanical'),
    ]
    const left = changesNotTold(s, p, receipts)
    expect(left.map((c) => [c.partner.company, c.changes.map((x) => x.label)])).toEqual([['Summit Roofing', ['Change order 2', 'RFI-001']]])
    expect(changeTellsPayload(left[0]!.changes)).toEqual([
      { kind: 'change_order_signed', changeId: 'co-2' },
      { kind: 'rfi_answered', changeId: 'rfi-1' },
    ])
    expect(changesNotTold(s, p, [])).toHaveLength(2)
  })
})

describe('Changed since you last opened', () => {
  it('holds what a company was told of until it presses We saw it, the newest tell first', () => {
    const s = initialGcState()
    const p = withChanges(s)
    const summit = companyId(s, 'Summit Roofing')
    const receipts = [
      receipt(s, { id: 'r1', kind: 'change_order_signed', changeId: 'co-1', toldOn: '2026-12-07' }),
      receipt(s, { id: 'r2', kind: 'change_order_signed', changeId: 'co-2', toldOn: '2026-12-09' }),
      receipt(s, { id: 'r3', kind: 'rfi_answered', changeId: 'rfi-1', toldOn: '2026-12-09', seenAt: '2026-12-09T21:00:00Z' }),
      receipt(s, { id: 'r4', kind: 'rfi_answered', changeId: 'rfi-1' }, 'Cool Breeze Mechanical'),
      // A change that is no longer on the job, and another job's.
      receipt(s, { id: 'r5', kind: 'rfi_answered', changeId: 'gone' }),
      receipt(s, { id: 'r6', kind: 'change_order_signed', changeId: 'co-1', projectId: 'another' }),
    ]
    expect(changedSince(s, p, summit, receipts).map((c) => [c.receiptId, c.change.label, c.toldOn])).toEqual([
      ['r2', 'Change order 2', '2026-12-09'],
      ['r1', 'Change order 1', '2026-12-07'],
    ])
    expect(changedSince(s, p, companyId(s, 'Cool Breeze Mechanical'), receipts).map((c) => c.receiptId)).toEqual(['r4'])
    expect(changedSince(s, p, summit, [])).toEqual([])
  })
})

describe('the office’s count', () => {
  it('says how many companies were told and how many pressed, and names who has not', () => {
    const s = initialGcState()
    const change = { kind: 'rfi_answered' as const, changeId: 'rfi-1' }
    const told = (summitSeen: boolean, coolSeen: boolean) => [
      receipt(s, { id: 'r1', ...change, toldOn: '2026-12-08', seenAt: summitSeen ? '2026-12-09T21:00:00Z' : null }),
      receipt(s, { id: 'r2', ...change, seenAt: coolSeen ? '2026-12-09T22:00:00Z' : null }, 'Cool Breeze Mechanical'),
      receipt(s, { id: 'r3', kind: 'change_order_signed', changeId: 'co-1' }),
    ]
    expect(companiesToldLine(s, change, told(false, false))).toEqual({ words: 'Told 2 companies on Dec 8. None has said it saw it.', notSeen: ['Summit Roofing', 'Cool Breeze Mechanical'], waiting: 'Not yet: Summit Roofing and Cool Breeze Mechanical.' })
    expect(companiesToldLine(s, change, told(true, false))).toEqual({ words: 'Told 2 companies on Dec 8. 1 has seen it.', notSeen: ['Cool Breeze Mechanical'], waiting: 'Not yet: Cool Breeze Mechanical.' })
    expect(companiesToldLine(s, change, told(true, true))).toEqual({ words: 'Told 2 companies on Dec 8. All 2 saw it.', notSeen: [], waiting: null })
  })

  it('names the one company when only one was told, and says nothing when nobody was', () => {
    const s = initialGcState()
    const change = { kind: 'change_order_signed' as const, changeId: 'co-1' }
    expect(companiesToldLine(s, change, [receipt(s, { id: 'r1', ...change })])).toEqual({ words: 'Told Summit Roofing on Dec 9. It has not said it saw it.', notSeen: ['Summit Roofing'], waiting: null })
    expect(companiesToldLine(s, change, [receipt(s, { id: 'r1', ...change, seenAt: '2026-12-09T21:00:00Z' })])).toEqual({ words: 'Told Summit Roofing on Dec 9. It saw it.', notSeen: [], waiting: null })
    expect(companiesToldLine(s, change, [])).toBeNull()
  })
})

describe('the office’s line before a tell (the card’s pick 4)', () => {
  it('reads Not told yet on a change that has a company to tell, and nothing on one that reaches no company', () => {
    const s = initialGcState()
    const p = withChanges(s)
    const quiet = { words: NOT_TOLD_YET, notSeen: [], waiting: null, notTold: null }
    expect(NOT_TOLD_YET).toBe('Not told yet.')
    expect(companiesToldOrNot(s, p, { kind: 'change_order_signed', changeId: 'co-1' }, [])).toEqual(quiet)
    expect(companiesToldOrNot(s, p, { kind: 'rfi_answered', changeId: 'rfi-1' }, [])).toEqual(quiet)
    // Signed and never sent to its trade, not signed yet, our own question, and one still open.
    expect(companiesToldOrNot(s, p, { kind: 'change_order_signed', changeId: 'co-3' }, [])).toBeNull()
    expect(companiesToldOrNot(s, p, { kind: 'change_order_signed', changeId: 'co-4' }, [])).toBeNull()
    expect(companiesToldOrNot(s, p, { kind: 'rfi_answered', changeId: 'rfi-2' }, [])).toBeNull()
    expect(companiesToldOrNot(s, p, { kind: 'rfi_answered', changeId: 'rfi-3' }, [])).toBeNull()
  })

  it('counts the told as before, and names a company still to tell when only some were', () => {
    const s = initialGcState()
    const p = withChanges(s)
    const change = { kind: 'rfi_answered' as const, changeId: 'rfi-1' }
    const summit = receipt(s, { id: 'r1', ...change })
    expect(companiesToldOrNot(s, p, change, [summit])).toEqual({ words: 'Told Summit Roofing on Dec 9. It has not said it saw it.', notSeen: ['Summit Roofing'], waiting: null, notTold: 'Not told yet: Cool Breeze Mechanical.' })
    const all = companiesToldOrNot(s, p, change, [summit, receipt(s, { id: 'r2', ...change }, 'Cool Breeze Mechanical')])
    expect(all?.words).toBe('Told 2 companies on Dec 9. None has said it saw it.')
    expect(all?.notTold).toBeNull()
  })
})
