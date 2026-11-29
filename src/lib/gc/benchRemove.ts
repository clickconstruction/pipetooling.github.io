/**
 * The bench's Remove press (v2.6749, punch list #153): a company with no history leaves Trade partners in
 * one press behind a confirm; a company with any history keeps only the ask's Will not do it and Cannot do
 * it, and no Remove shows on its row. History is what the office would lose: a work order, a quote, an ask,
 * a contact logged, a promise, a paper sent or come in, a portal opened, a vetting form sent. The server
 * function `gc_remove_bench_company` holds the same rule over every table and refuses in words, so a stale
 * row never takes a company that was asked a minute ago. It also sees what this screen cannot: an email we
 * sent the company (`gc_trade_messages`, a dev's to read) holds it too, refused as *since we emailed them*
 * (v2.8491; it read *they wrote to us from their portal*, which that table never holds). Pure; the write is `removeGcBenchCompany` in gcIo.
 *
 * So the press can be refused (finding 338, a walk of 2026-11-27, on a ZZ Test company). The confirm no longer promises
 * that the row leaves: it names the three things this screen cannot see. A refusal is a `BenchRemoveRefused`, whose
 * message is the function's own sentence and nothing else. The row keeps that reason and draws no press again until
 * the page is read anew, so the same refusal is not offered twice in one sitting.
 *
 * Since v2.8899 (finding 338, part 3) the list reads the function's own hold (`gc_bench_holds`, migration
 * 20261127165916, `loadGcBenchHolds` in gcIo): the press shows exactly where the function would take the company, and
 * the confirm promises again. `benchRemoveHold` below is the fallback alone, for a company the read did not answer:
 * the read is out, it failed, or the caller is not the office. A hold that lands between the read and the press is
 * still refused on the row.
 */
import type { Partner } from './types'

/** Why the row shows no Remove: the first piece of history on the company, in words. Null: nothing, the press shows. */
export function benchRemoveHold(p: Partner): string | null {
  if (p.won > 0) return 'They hold a work order with us.'
  if (p.bids > 0) return 'They quoted for us.'
  if (p.invited > 0) return 'They were asked to quote.'
  if ((p.contacts?.length ?? 0) > 0) return 'A contact is logged on them.'
  if (p.promisesMade > 0) return 'They gave us a promise.'
  if (p.msa !== 'none' || p.msaSentOn || p.w9 || p.w9SentOn || p.coiExpires || p.coiReceived) return 'Papers went to them or came in.'
  if (p.portalOpenedOn) return 'They opened their portal.'
  if (p.vetting?.form) return 'They sent us their form.'
  return null
}

/**
 * The function's hold on one company as the list read it: its reason in words, null where the remove would work, and
 * undefined where the read did not answer for this company.
 */
export type BenchServerHold = string | null | undefined

/** The press shows where the function would take the company. With no answer from the read, the screen's own count decides. */
export function canRemoveFromBench(p: Partner, serverHold?: BenchServerHold): boolean {
  if (serverHold !== undefined) return serverHold === null
  return benchRemoveHold(p) === null
}

export const BENCH_REMOVE_PRESS = 'Remove from the bench…'
export const BENCH_REMOVE_CONFIRM = 'Remove from the bench'
export const BENCH_REMOVE_PRESS_TITLE = 'No quote, no ask, no work order and no contact logged. Press to take them off the bench.'

/** What the confirm says will happen when the list read the function's hold and it holds nothing: the plain promise. */
export const BENCH_REMOVE_LEAVES = 'Their row leaves Trade partners.'

/**
 * What the confirm says when the read did not answer: the row leaves unless one of the three things only the server
 * sees holds the company, and then the row says which.
 */
export const BENCH_REMOVE_UNLESS = 'Their row leaves Trade partners unless we emailed them, they sent a file or they have a Messages thread. If one of those holds them, the row stays and says why.'

/**
 * The server turned the remove down on purpose (`gc_remove_bench_company` raises `P0001` in plain words). Its message
 * is the reason alone, so the row says it as it stands and not as *Failed to remove the company from the bench: …*,
 * which read twice over: the function's sentence already says the company stays.
 */
export class BenchRemoveRefused extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'BenchRemoveRefused'
  }
}

/**
 * The confirm window's words. `fromProspects`: the company came from Prospects → Subs, so its card goes back on the
 * lane. `serverRead`: the list read the function's hold for this company, so the window promises; without it the
 * window names what the screen cannot see.
 */
export function benchRemoveConfirmWords(company: string, fromProspects: boolean, serverRead = false): { title: string; message: string; confirmLabel: string } {
  const back = fromProspects ? ' Their card goes back on Prospects → Subs to call again.' : ''
  return {
    title: `Remove ${company} from the bench?`,
    message: `${company} has no quote, no ask, no work order and no contact logged. ${serverRead ? BENCH_REMOVE_LEAVES : BENCH_REMOVE_UNLESS}${back}`,
    confirmLabel: BENCH_REMOVE_CONFIRM,
  }
}

/** The fallback when the write fails with no reason of its own. */
export const BENCH_REMOVE_FAILED = 'The remove did not go through.'
