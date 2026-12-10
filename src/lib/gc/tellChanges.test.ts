/**
 * Tell the trades sends the two changes (punch list #494, PR 5b): every company with what it is told, the email each
 * change goes as, and the window's words. Run on the schedule's test job, Fair Oaks D, where Summit Roofing has the
 * roof and Cool Breeze Mechanical the rooftop units. Every name is made up.
 */
import { describe, expect, it } from 'vitest'
import { addDays } from './building'
import type { CompanyChangeReceipt } from './changesToTell'
import { changeEmail, drawEmailFor } from './drawEmail'
import { plainWordsFailures } from '../plainWords'
import { moveRecord, planMove } from './schedule/moves'
import { initialGcState } from './schedule/testState'
import { companiesNotTold } from './schedule/tellWindow'
import { datesOnlyTells, ordersWithTradeChanges, projectWithOrders, rfiAnswerEmail, rfiAnswerEmailKey, tellChipWords, tellWords, tradesToTell } from './tellChanges'
import type { ChangeOrder, GcProject, GcState, Rfi } from './types'

const s: GcState = initialGcState()
const job = s.projects.find((p) => p.id === 'fairoaksd')!
const companyId = (company: string) => s.partners.find((p) => p.company === company)!.id
const packageOf = (company: string) => job.packages.find((k) => k.invites.some((i) => i.id === k.awardedInviteId && i.partnerId === companyId(company)))!
const lineOf = (company: string) => job.schedule!.activities.find((a) => a.packageId === packageOf(company).id && !a.inspection)!.lineId

function order(over: Partial<ChangeOrder> & Pick<ChangeOrder, 'id' | 'number'>): ChangeOrder {
  return {
    description: 'Add two roof drains.',
    reason: 'owner',
    schedule: 'none',
    packageId: packageOf('Summit Roofing').id,
    cost: 1800,
    price: 1980,
    status: 'signed',
    sentOn: '2026-12-01',
    answeredOn: '2026-12-03',
    pctDone: 0,
    tradeChange: { status: 'sent', sentOn: '2026-12-04', signedOn: null, sovLineId: 'line-co' },
    ...over,
  }
}

function rfi(over: Partial<Rfi> & Pick<Rfi, 'id' | 'number'>): Rfi {
  return { question: 'Which curb at the rooftop units?', sheets: [], packageId: null, partnerId: null, askedOn: '2026-12-01', holds: [], neededDays: 3, sentToArchitectOn: null, answer: { on: '2026-12-05', text: 'The 14 inch curb on M-201.', by: 'us', impact: 'none', cost: 0, days: 0 }, changeOrderId: null, ...over }
}

/** The job as the schedule reads it: its RFIs, and its change orders with their money hidden and no trade side. */
function asScheduleReads(rfis: Rfi[], orders: ChangeOrder[] = []): GcProject {
  return { ...job, rfis, changeOrders: orders.map(({ tradeChange: _trade, ...co }) => ({ ...co, cost: 0, price: 0 })) }
}

/** Fair Oaks D with TPO membrane 30 days later: Summit Roofing and Cool Breeze Mechanical have moved dates. */
function moved(p: GcProject): GcProject {
  const a = p.schedule!.activities.find((x) => x.lineId === 'froof-1')!
  const plan = planMove(p, 'froof-1', addDays(a.start, 30), addDays(a.finish, 30))!
  const move = moveRecord(p.schedule!, 'froof-1', plan, { reason: 'weather', note: 'Rain stopped the roof for a week.', by: 'Robert' }, s.today)
  return { ...p, schedule: { ...p.schedule!, activities: plan.activities, moves: [move] } }
}

const receipt = (over: Pick<CompanyChangeReceipt, 'kind' | 'changeId'>, company = 'Summit Roofing'): CompanyChangeReceipt => ({ id: `r-${over.changeId}-${company}`, projectId: 'fairoaksd', companyId: companyId(company), toldOn: '2026-12-09', seenAt: null, ...over })

describe('ordersWithTradeChanges', () => {
  const bare = ({ tradeChange: _trade, ...co }: ChangeOrder): ChangeOrder => co
  const send = { change_order_id: 'co-1', drive_url: null, file_name: null, recorded_by: null, sent_by: null, sent_on: '2026-12-04', signed_on: null, sow_id: 'sow-1', sow_line_id: 'row-9' }

  it('lays the trade side over the change order it was sent for, and leaves the rest as they came', () => {
    const orders = [bare(order({ id: 'co-1', number: 1 })), bare(order({ id: 'co-2', number: 2 }))]
    const out = ordersWithTradeChanges(orders, { sowLines: [{ id: 'row-9', sow_id: 'sow-1', position: 4, scope_item_id: 'line-co' }], tradeSends: [send] })
    expect(out[0]!.tradeChange).toEqual({ status: 'sent', sentOn: '2026-12-04', signedOn: null, sovLineId: 'line-co' })
    expect(out[1]).toBe(orders[1])
  })

  it('reads a signed send as signed, and keeps the line’s own id where it is no scope item’s', () => {
    const out = ordersWithTradeChanges([bare(order({ id: 'co-1', number: 1 }))], { sowLines: [{ id: 'row-9', sow_id: 'sow-1', position: 4, scope_item_id: null }], tradeSends: [{ ...send, signed_on: '2026-12-06' }] })
    expect(out[0]!.tradeChange).toEqual({ status: 'signed', sentOn: '2026-12-04', signedOn: '2026-12-06', sovLineId: 'row-9' })
  })
})

describe('an answered RFI’s email', () => {
  it('is kind answer under the RFI’s own key, with the question, the answer and the press', () => {
    const mail = rfiAnswerEmail(job, rfi({ id: 'rfi-7', number: 7 }), 'en')
    expect(mail).toEqual({
      kind: 'answer',
      key: 'rfi-7:rfiAnswer',
      subject: `RFI-007 on ${job.name} has an answer`,
      lines: ['The question: Which curb at the rooftop units?', 'The answer: The 14 inch curb on M-201.', 'In your portal, press We saw it.'],
    })
    expect(rfiAnswerEmailKey('rfi-7')).toBe('rfi-7:rfiAnswer')
  })

  it('goes in Spanish to a company that reads Spanish, and not at all while the RFI is open', () => {
    const es = rfiAnswerEmail(job, rfi({ id: 'rfi-7', number: 7 }), 'es')!
    expect(es.subject).toBe(`RFI-007 de ${job.name} tiene respuesta`)
    expect(es.lines[2]).toBe('En su portal, presione Lo vimos.')
    expect(rfiAnswerEmail(job, rfi({ id: 'rfi-8', number: 8, answer: null }), 'en')).toBeNull()
  })
})

describe('tradesToTell', () => {
  it('is the dates alone without a read of the changes', () => {
    const p = moved(asScheduleReads([rfi({ id: 'rfi-1', number: 1, partnerId: companyId('Summit Roofing') })]))
    expect(tradesToTell(s, p, null)).toEqual(datesOnlyTells(companiesNotTold(s, p)))
    expect(tradesToTell(s, p, null).map((t) => t.partner.company)).toEqual(['Summit Roofing', 'Cool Breeze Mechanical'])
  })

  it('adds a company’s untold changes under its dates, and a company with only a change after them', () => {
    const co = order({ id: 'co-1', number: 1 })
    // Hill Electric asked RFI-002 and has no moved date.
    const asker = s.partners.find((x) => x.company !== 'Summit Roofing' && x.company !== 'Cool Breeze Mechanical')!
    const p = moved(asScheduleReads([rfi({ id: 'rfi-1', number: 1, partnerId: companyId('Summit Roofing'), holds: [lineOf('Cool Breeze Mechanical')] }), rfi({ id: 'rfi-2', number: 2, partnerId: asker.id })], [co]))
    const tells = tradesToTell(s, p, { receipts: [], orders: [co] })
    expect(tells.map((t) => [t.partner.company, Boolean(t.dates), t.changes.map((c) => c.change.label)])).toEqual([
      ['Summit Roofing', true, ['Change order 1', 'RFI-001']],
      ['Cool Breeze Mechanical', true, ['RFI-001']],
      [asker.company, false, ['RFI-002']],
    ])
  })

  it('sends a signed change order as the email it was sent to sign with, amount and key and all', () => {
    const co = order({ id: 'co-1', number: 1 })
    const p = asScheduleReads([], [co])
    const [summit] = tradesToTell(s, p, { receipts: [], orders: [co] })
    const whole = projectWithOrders(p, [co])
    const sent = changeEmail({ ...drawEmailFor(whole, co.packageId!)!, lang: 'en' }, co)!
    expect(summit!.changes).toEqual([{ change: { kind: 'change_order_signed', changeId: 'co-1', label: 'Change order 1', words: 'Add two roof drains.' }, email: { kind: 'change', key: 'co-1:change', subject: sent.subject, lines: sent.lines } }])
    expect(JSON.stringify(summit!.changes[0]!.email.lines)).toContain('$1,800')
  })

  it('offers no change order the read does not hold, and none a company was told of', () => {
    const co = order({ id: 'co-1', number: 1 })
    const p = asScheduleReads([rfi({ id: 'rfi-1', number: 1, partnerId: companyId('Summit Roofing') })], [co])
    // The change orders' table answered nothing to this reader: the RFI still goes.
    expect(tradesToTell(s, p, { receipts: [], orders: [] }).map((t) => t.changes.map((c) => c.change.label))).toEqual([['RFI-001']])
    const told = [receipt({ kind: 'change_order_signed', changeId: 'co-1' }), receipt({ kind: 'rfi_answered', changeId: 'rfi-1' })]
    expect(tradesToTell(s, p, { receipts: told, orders: [co] })).toEqual([])
  })
})

describe('the window’s words', () => {
  const co = order({ id: 'co-1', number: 1 })
  const rfis = [rfi({ id: 'rfi-1', number: 1, partnerId: companyId('Summit Roofing'), holds: [lineOf('Cool Breeze Mechanical')] })]

  it('keeps the dates’ own words while only dates are in it', () => {
    const w = tellWords(tradesToTell(s, moved(asScheduleReads([])), { receipts: [], orders: [] }))
    expect(w.title).toBe('Tell the trades their dates moved')
    expect(`${w.notTold} ${w.how}`).toBe('1 move not told yet. Each company gets one email, in its language, with its old and new days and why. It answers from its portal.')
    expect(w.emails).toBe("2 emails go out, each with the company's portal link.")
    expect(w.tip).toBe('Each company whose days moved gets one email with its old and new days and why.')
  })

  it('says what changed once a change is in it, and counts a change once however many companies hear it', () => {
    const tells = tradesToTell(s, moved(asScheduleReads(rfis, [co])), { receipts: [], orders: [co] })
    const w = tellWords(tells)
    expect(w.title).toBe('Tell the trades what changed')
    expect(w.notTold).toBe('1 move and 2 changes not told yet.')
    expect(w.emails).toBe("Up to 5 emails go out, each with the company's portal link. A change order that was emailed to sign is not emailed again.")
    expect(tells.map(tellChipWords)).toEqual(['2 lines · 2 changes', '3 lines · 1 change'])
  })

  it('names no move where none moved', () => {
    const w = tellWords(tradesToTell(s, asScheduleReads(rfis), { receipts: [], orders: [] }))
    expect(w.notTold).toBe('1 change not told yet.')
    expect(w.emails).toBe("2 emails go out, each with the company's portal link.")
    expect(tradesToTell(s, asScheduleReads(rfis), { receipts: [], orders: [] }).map(tellChipWords)).toEqual(['1 change', '1 change'])
  })

  it('reads in plain words', () => {
    const w = tellWords(tradesToTell(s, moved(asScheduleReads(rfis, [co])), { receipts: [], orders: [co] }))
    for (const words of [w.title, w.notTold, ...w.how.split('. '), ...w.emails.split('. '), ...w.tip.split('. '), 'In your portal, press We saw it.']) expect(plainWordsFailures(words), words).toEqual([])
  })
})
