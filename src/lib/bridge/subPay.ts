import { type SheetStandingContext, sheetStanding } from '../subWorkOrders/sheetStanding'
import { nextPayRunYmd } from '../subWorkOrders/subLaborPayRun'

export type SubPayment = { ymd: string | null; reason: string; estimated?: boolean }
export type SubPay = Record<string, SubPayment>

/** Eligibility belongs to Jobs → Subs → Pay. Only a ready or queued sheet can land on a run.
 * Never give a waiting sheet a date just because it has an open balance. */
export function subPayment(
  sheet: Parameters<typeof sheetStanding>[0],
  balance: Parameters<typeof sheetStanding>[1],
  context: SheetStandingContext,
  runDay: string | null,
): SubPayment {
  const { payWhen } = sheetStanding(sheet, balance, context)
  if (payWhen.kind !== 'ready' && payWhen.kind !== 'queued') {
    const reasons: Partial<Record<typeof payWhen.kind, string>> = { gap: 'No agreement', work: 'Work in progress', walk: 'Waiting for inspection' }
    return { ymd: null, reason: reasons[payWhen.kind] ?? payWhen.label }
  }
  const eligible = payWhen.kind === 'ready' ? context.todayYmd : sheet.payable_after!.trim().slice(0, 10)
  const ymd = nextPayRunYmd(runDay, eligible)
  const status = payWhen.kind === 'ready' ? 'Ready' : 'Queued'
  // With no regular run, budget the money as soon as Jobs says it can be paid.
  return ymd ? { ymd, reason: status } : { ymd: eligible, reason: status, estimated: true }
}
