/**
 * GC mode, the real build, the schedule's PR 13b: Tell the trades (to-dos/gc-mode/mockups/schedule-pr13.md on branch
 * spike/gc-mode). Each company whose days changed gets one email through the one sender, `gc-trade-email`, kind
 * `dates`, in its language, with `datesMessage`'s words (call 1). Once it went, or went before under the same key, its
 * tells are recorded with the send's log row (call 2). A company refused stays untold, and the next press reaches it
 * alone (call 3). It never throws: each company is told or named with why.
 *
 * Since punch list #494's PR 5b the press also tells a company of a signed change order and an answered RFI
 * (`./tellChanges.ts`): one email a change through the same sender, then its receipt (`gc_record_change_tells`). Each
 * part of a company's tell stands alone, so a change that is refused never holds its dates, and it is named with why.
 */
import { changeOrdersFromRows } from './changeOrderRows'
import { loadGcTradeSends } from './drawsIo'
import { ordersWithTradeChanges } from './drawRows'
import { loadGcChangeOrders, loadGcCompanyChangeReceipts, recordChangeTells } from './gcIo'
import { recordScheduleTells } from './scheduleIo'
import { datesMessage } from './schedule/tellTrades'
import { datesEmailKey, tellShown } from './schedule/tellWindow'
import type { ChangesRead, TradeTell } from './tellChanges'
import { gcTradeEmailRefusal, gcTradeEmailRefusalWords, tradeMailLang } from './tradeEmail'
import { sendGcTradeEmail } from './tradeEmailIo'
import type { GcProject, GcState } from './types'
import { formatErrorMessage } from '../../utils/errorHandling'

export interface TellTheTrades {
  /** Each company at least one part of its tell reached. */
  told: { companyId: string; company: string }[]
  /**
   * Each part not told, with the office's words for why. `what` names the part once a company has a change in its
   * tell: "its dates moved", "of Change order 4". Without it the company had only its dates.
   */
  refused: { companyId: string; company: string; words: string; what?: string }[]
}

/** The words when the email went but the record of it did not save: the next press sends nothing and saves it. */
export const TOLD_NOT_RECORDED = 'The email went, but who was told was not saved. Press Tell again. It sends nothing and saves it.'

/** The words when a change's email went, or went before, and its receipt did not save: the record's reason follows. */
export const CHANGE_NOT_RECORDED = 'The email went, but the company was not saved as told.'

/**
 * What the two changes read beside the schedule: who was told of what, and the job's change orders whole with their
 * trade side. The schedule's own change orders hide their money, and a change order's email names its amount. A reader
 * the change orders' table answers nothing to has no change order to tell, and its answered RFIs still go.
 */
export async function loadChangesToTell(projectId: string, packageIds: string[]): Promise<ChangesRead> {
  const [rows, sends, receipts] = await Promise.all([loadGcChangeOrders([projectId]), loadGcTradeSends(packageIds), loadGcCompanyChangeReceipts([projectId])])
  return { receipts, orders: ordersWithTradeChanges(changeOrdersFromRows(rows), sends) }
}

export async function tellTheTrades(state: GcState, project: GcProject, companies: TradeTell[]): Promise<TellTheTrades> {
  const told: TellTheTrades['told'] = []
  const refused: TellTheTrades['refused'] = []
  for (const c of companies) {
    const who = { companyId: c.partner.id, company: c.partner.company }
    const lang = tradeMailLang(c.partner.lang)
    const named = c.changes.length > 0
    let reached = false
    if (c.dates) {
      const dates = c.dates
      const part = named ? { what: 'its dates moved' } : {}
      const { subject, lines } = datesMessage(project, c.partner, dates, lang)
      const key = await datesEmailKey(dates.moves.map((m) => m.id))
      const sent = await sendGcTradeEmail({ companyId: c.partner.id, kind: 'dates', key, projectId: project.id, lang, subject, lines })
      if (!sent.ok) refused.push({ ...who, words: gcTradeEmailRefusal(sent.key), ...part })
      else {
        try {
          await recordScheduleTells(
            project.id,
            c.partner.id,
            sent.emailSendLogId,
            dates.moves.map((m) => ({ moveId: m.id, shown: tellShown(state, project, m, c.partner.id) })),
          )
          reached = true
        } catch {
          refused.push({ ...who, words: TOLD_NOT_RECORDED, ...part })
        }
      }
    }
    // One email a change: its key is the change's, so a change order emailed to sign before sends nothing again.
    for (const { change, email } of c.changes) {
      const part = { what: `of ${change.label}` }
      const sent = await sendGcTradeEmail({ companyId: c.partner.id, kind: email.kind, key: email.key, projectId: project.id, lang, subject: email.subject, lines: email.lines })
      if (!sent.ok) {
        refused.push({ ...who, words: gcTradeEmailRefusalWords(sent), ...part })
        continue
      }
      try {
        await recordChangeTells(project.id, c.partner.id, sent.emailSendLogId, [{ kind: change.kind, changeId: change.changeId }])
        reached = true
      } catch (e) {
        // The record's own reason: it refuses a change that is no longer signed, sent or answered, and a press again does not mend that.
        refused.push({ ...who, words: `${CHANGE_NOT_RECORDED} ${formatErrorMessage(e)}`, ...part })
      }
    }
    if (reached) told.push(who)
  }
  return { told, refused }
}
