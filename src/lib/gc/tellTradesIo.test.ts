/**
 * The schedule's PR 13b (./tellTradesIo.ts): one email per company through `gc-trade-email`, kind `dates`, with its key
 * and `datesMessage`'s words; the tells recorded with the send's log row after a send that went, or went before; a
 * company refused named with the office's words and nothing recorded for it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANGE_NOT_RECORDED, TOLD_NOT_RECORDED, loadChangesToTell, tellTheTrades } from './tellTradesIo'
import { loadGcTradeSends } from './drawsIo'
import { loadGcChangeOrders, loadGcCompanyChangeReceipts, recordChangeTells } from './gcIo'
import { recordScheduleTells } from './scheduleIo'
import { datesOnlyTells, tradesToTell } from './tellChanges'
import { NO_DRAWS } from './drawRows'
import { sendGcTradeEmail } from './tradeEmailIo'
import { GC_TRADE_EMAIL_REFUSALS } from './tradeEmail'
import { addDays } from './building'
import { moveRecord, planMove } from './schedule/moves'
import { datesMessage } from './schedule/tellTrades'
import { companiesNotTold, datesEmailKey, tellShown } from './schedule/tellWindow'
import { initialGcState } from './schedule/testState'
import type { ChangeOrder, GcProject, GcState, Rfi } from './types'

vi.mock('./tradeEmailIo', () => ({ sendGcTradeEmail: vi.fn() }))
vi.mock('./scheduleIo', () => ({ recordScheduleTells: vi.fn(() => Promise.resolve(1)) }))
vi.mock('./gcIo', () => ({ recordChangeTells: vi.fn(() => Promise.resolve(1)), loadGcChangeOrders: vi.fn(), loadGcCompanyChangeReceipts: vi.fn() }))
vi.mock('./drawsIo', () => ({ loadGcTradeSends: vi.fn() }))

const s: GcState = initialGcState()
/** Fair Oaks D with TPO membrane 30 days later: Summit Roofing and Cool Breeze Mechanical to tell. */
function moved(): GcProject {
  const p = s.projects.find((x) => x.id === 'fairoaksd')!
  const a = p.schedule!.activities.find((x) => x.lineId === 'froof-1')!
  const plan = planMove(p, 'froof-1', addDays(a.start, 30), addDays(a.finish, 30))!
  const move = moveRecord(p.schedule!, 'froof-1', plan, { reason: 'weather', note: 'Rain stopped the roof for a week.', by: 'Robert' }, s.today)
  return { ...p, schedule: { ...p.schedule!, activities: plan.activities, moves: [move] } }
}

beforeEach(() => {
  vi.mocked(sendGcTradeEmail).mockReset()
  vi.mocked(recordScheduleTells).mockReset().mockResolvedValue(1)
  vi.mocked(recordChangeTells).mockReset().mockResolvedValue(1)
})

describe('tellTheTrades (the schedule’s PR 13b)', () => {
  it('emails each company once with kind dates, its key and its words, and records the tells of the one that went', async () => {
    const p = moved()
    const companies = companiesNotTold(s, p)
    vi.mocked(sendGcTradeEmail)
      .mockResolvedValueOnce({ ok: true, companyId: 'summit', messageId: 'msg-1', emailSendLogId: 'log-1', to: ['Carla'], already: false })
      .mockResolvedValueOnce({ ok: false, key: 'noEmail', detail: null })
    const out = await tellTheTrades(s, p, datesOnlyTells(companies))
    const summit = companies[0]!
    const key = await datesEmailKey(['move-1'])
    expect(vi.mocked(sendGcTradeEmail).mock.calls[0]![0]).toEqual({ companyId: 'summit', kind: 'dates', key, projectId: 'fairoaksd', lang: 'en', ...datesMessage(p, summit.partner, summit, 'en') })
    expect(sendGcTradeEmail).toHaveBeenCalledTimes(2)
    expect(recordScheduleTells).toHaveBeenCalledTimes(1)
    expect(recordScheduleTells).toHaveBeenCalledWith('fairoaksd', 'summit', 'log-1', [{ moveId: 'move-1', shown: tellShown(s, p, p.schedule!.moves![0]!, 'summit') }])
    expect(out).toEqual({
      told: [{ companyId: 'summit', company: 'Summit Roofing' }],
      refused: [{ companyId: 'coolbreeze', company: 'Cool Breeze Mechanical', words: GC_TRADE_EMAIL_REFUSALS.noEmail }],
    })
  })

  it('records a send that went before under the same key, so a press again saves who was told and sends nothing new', async () => {
    const p = moved()
    vi.mocked(sendGcTradeEmail).mockResolvedValue({ ok: true, companyId: 'summit', messageId: 'msg-1', emailSendLogId: 'log-first', to: ['Carla'], already: true })
    const out = await tellTheTrades(s, p, datesOnlyTells(companiesNotTold(s, p).slice(0, 1)))
    expect(recordScheduleTells).toHaveBeenCalledWith('fairoaksd', 'summit', 'log-first', expect.any(Array))
    expect(out.told).toEqual([{ companyId: 'summit', company: 'Summit Roofing' }])
  })

  it('names a company whose email went but whose record did not save, and says to press again', async () => {
    const p = moved()
    vi.mocked(sendGcTradeEmail).mockResolvedValue({ ok: true, companyId: 'summit', messageId: 'msg-1', emailSendLogId: null, to: ['Carla'], already: false })
    vi.mocked(recordScheduleTells).mockRejectedValue(new Error('down'))
    const out = await tellTheTrades(s, p, datesOnlyTells(companiesNotTold(s, p).slice(0, 1)))
    expect(recordScheduleTells).toHaveBeenCalledWith('fairoaksd', 'summit', null, expect.any(Array))
    expect(out).toEqual({ told: [], refused: [{ companyId: 'summit', company: 'Summit Roofing', words: TOLD_NOT_RECORDED }] })
  })
})

/** The roof's company, its trade, and a change order and an RFI to tell it of. */
const summitId = s.partners.find((x) => x.company === 'Summit Roofing')!.id
const roof = s.projects.find((x) => x.id === 'fairoaksd')!.packages.find((k) => k.invites.some((i) => i.id === k.awardedInviteId && i.partnerId === summitId))!
const co: ChangeOrder = { id: 'co-1', number: 1, description: 'Add two roof drains.', reason: 'owner', schedule: 'none', packageId: roof.id, cost: 1800, price: 1980, status: 'signed', sentOn: '2026-12-01', answeredOn: '2026-12-03', pctDone: 0, tradeChange: { status: 'sent', sentOn: '2026-12-04', signedOn: null, sovLineId: 'line-co' } }
const answered: Rfi = { id: 'rfi-1', number: 1, question: 'Which curb at the rooftop units?', sheets: [], packageId: null, partnerId: summitId, askedOn: '2026-12-01', holds: [], neededDays: 3, sentToArchitectOn: null, answer: { on: '2026-12-05', text: 'The 14 inch curb on M-201.', by: 'us', impact: 'none', cost: 0, days: 0 }, changeOrderId: null }
const went = (logId: string, already = false) => ({ ok: true as const, companyId: summitId, messageId: 'msg', emailSendLogId: logId, to: ['Carla'], already })

describe('tellTheTrades with a signed change order and an answered RFI (punch list #494, PR 5b)', () => {
  it('sends one email a change under the change’s own key after the dates, and records each with its send', async () => {
    const p = { ...moved(), rfis: [answered] }
    const [summit] = tradesToTell(s, p, { receipts: [], orders: [co] })
    vi.mocked(sendGcTradeEmail).mockResolvedValueOnce(went('log-dates')).mockResolvedValueOnce(went('log-first', true)).mockResolvedValueOnce(went('log-rfi'))
    const out = await tellTheTrades(s, p, [summit!])
    expect(vi.mocked(sendGcTradeEmail).mock.calls.map((c) => [c[0].kind, c[0].key.replace(/^dates:.*/, 'dates')])).toEqual([
      ['dates', 'dates'],
      ['change', 'co-1:change'],
      ['answer', 'rfi-1:rfiAnswer'],
    ])
    expect(vi.mocked(sendGcTradeEmail).mock.calls[2]![0]).toEqual({ companyId: summitId, kind: 'answer', key: 'rfi-1:rfiAnswer', projectId: 'fairoaksd', lang: 'en', subject: summit!.changes[1]!.email.subject, lines: summit!.changes[1]!.email.lines })
    // The change order's email went when it was sent to sign: nothing is mailed again, and the first send's row is kept.
    expect(vi.mocked(recordChangeTells).mock.calls).toEqual([
      ['fairoaksd', summitId, 'log-first', [{ kind: 'change_order_signed', changeId: 'co-1' }]],
      ['fairoaksd', summitId, 'log-rfi', [{ kind: 'rfi_answered', changeId: 'rfi-1' }]],
    ])
    expect(out).toEqual({ told: [{ companyId: summitId, company: 'Summit Roofing' }], refused: [] })
  })

  it('keeps going past a part that is refused, and names it with the mail service’s reason', async () => {
    const p = { ...moved(), rfis: [answered] }
    const [summit] = tradesToTell(s, p, { receipts: [], orders: [co] })
    vi.mocked(sendGcTradeEmail)
      .mockResolvedValueOnce({ ok: false, key: 'noEmail', detail: null })
      .mockResolvedValueOnce({ ok: false, key: 'sendFailed', detail: 'That address is on a domain that takes no mail.' })
      .mockResolvedValueOnce(went('log-rfi'))
    const out = await tellTheTrades(s, p, [summit!])
    expect(recordScheduleTells).not.toHaveBeenCalled()
    expect(recordChangeTells).toHaveBeenCalledTimes(1)
    expect(out).toEqual({
      told: [{ companyId: summitId, company: 'Summit Roofing' }],
      refused: [
        { companyId: summitId, company: 'Summit Roofing', words: GC_TRADE_EMAIL_REFUSALS.noEmail, what: 'its dates moved' },
        { companyId: summitId, company: 'Summit Roofing', words: 'The email did not go out. The mail service said: That address is on a domain that takes no mail.', what: 'of Change order 1' },
      ],
    })
  })

  it('names a change whose receipt did not save with the record’s own reason, and tells nobody of it', async () => {
    const p = { ...s.projects.find((x) => x.id === 'fairoaksd')!, rfis: [answered] }
    const [summit] = tradesToTell(s, p, { receipts: [], orders: [] })
    vi.mocked(sendGcTradeEmail).mockResolvedValue(went('log-rfi'))
    vi.mocked(recordChangeTells).mockRejectedValue(new Error('A question in this tell is not answered on this job. Reload and try again.'))
    const out = await tellTheTrades(s, p, [summit!])
    expect(out.told).toEqual([])
    expect(out.refused).toEqual([{ companyId: summitId, company: 'Summit Roofing', words: `${CHANGE_NOT_RECORDED} A question in this tell is not answered on this job. Reload and try again.`, what: 'of RFI-001' }])
  })
})

describe('loadChangesToTell', () => {
  it('reads the receipts and the job’s change orders whole, with the trade side laid over', async () => {
    vi.mocked(loadGcChangeOrders).mockResolvedValue([])
    vi.mocked(loadGcTradeSends).mockResolvedValue(NO_DRAWS)
    vi.mocked(loadGcCompanyChangeReceipts).mockResolvedValue([{ id: 'r1', projectId: 'fairoaksd', companyId: summitId, kind: 'rfi_answered', changeId: 'rfi-1', toldOn: '2026-12-09', seenAt: null }])
    const read = await loadChangesToTell('fairoaksd', [roof.id])
    expect(loadGcChangeOrders).toHaveBeenCalledWith(['fairoaksd'])
    expect(loadGcTradeSends).toHaveBeenCalledWith([roof.id])
    expect(read).toEqual({ receipts: [expect.objectContaining({ id: 'r1' })], orders: [] })
  })
})
