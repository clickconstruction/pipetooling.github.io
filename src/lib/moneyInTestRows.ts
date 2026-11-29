/**
 * Money in: a test payment is no money (punch list #440, piece 1). Pure.
 *
 * The Dashboard's Money in bar and Bills sent's By day paid both answer what came in on a day. By day paid left
 * out a payment on a test bill or a ZZ test job, and Money in counted it, so one day could read two figures. Both
 * read one rule now, `isBillsTestRow` (`billing/billTestRows.ts`): a payment is a test when its bill was made in
 * Stripe's test mode, or when its job is a ZZ test job.
 *
 * Money in holds a payment in two lists: every payment typed in (`payments`), and the ones no deposit carries yet
 * (`unlinked`, the drawer). A test payment leaves both, so it is on no day, in no drawer and in no figure. A bank
 * deposit, a return case and an open bill are not payments typed onto a job, and this file leaves them alone.
 */
import { isBillsTestRow, type BillsTestBill, type BillsTestJob } from './billing/billTestRows'

/** What Money in reads to tell a test payment: the bill each payment is on, what says a bill is a test, and each job's names. */
export type MoneyInTestFacts = {
  /** Payment id → the bill it was applied to. A payment on no bill has no entry. */
  billOfPayment: ReadonlyMap<string, string>
  /** Bill id → what of the bill says it is a test. Only the bills made in Stripe's test mode need be here. */
  bills: ReadonlyMap<string, BillsTestBill>
  /** Job id → the job's own name and its customer's name. */
  jobs: ReadonlyMap<string, BillsTestJob>
}

/** A payment as either list holds it. */
type MoneyInPaymentKey = { paymentId: string; jobId: string | null }

/** True for a payment on a bill made in Stripe's test mode, and for any payment on a ZZ test job. */
export function isMoneyInTestPayment(p: MoneyInPaymentKey, facts: MoneyInTestFacts): boolean {
  const billId = facts.billOfPayment.get(p.paymentId)
  return isBillsTestRow(billId ? facts.bills.get(billId) : undefined, p.jobId ? facts.jobs.get(p.jobId) : undefined)
}

/** Both lists of payments with the tests left out. Everything else Money in reads passes through untouched. */
export function moneyInWithoutTestRows<P extends MoneyInPaymentKey, U extends MoneyInPaymentKey>(lists: { payments: ReadonlyArray<P>; unlinked: ReadonlyArray<U> }, facts: MoneyInTestFacts): { payments: P[]; unlinked: U[] } {
  return {
    payments: lists.payments.filter((p) => !isMoneyInTestPayment(p, facts)),
    unlinked: lists.unlinked.filter((u) => !isMoneyInTestPayment(u, facts)),
  }
}
