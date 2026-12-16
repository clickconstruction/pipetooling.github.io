/**
 * Lives under `_shared` beside `changeOrderBridge.ts`, which reads it, so the dev seat's `plan_change_order` reads the
 * same rules by path (v2.9502); the app reads it through `src/lib/bidDocuments/changeOrderContract.ts`, which exports it again.
 *
 * What a change order does to the contract price, worked out and never typed: the bid's agreed
 * price, the change orders the customer already signed on it, this one, and the price after it.
 * The form's own checklist asks for the "updated total contract price after the change", and until
 * now the office worked that sum by hand. The same read gives this change order its number on the
 * bid: every change order already written on it, plus one.
 *
 * Pure. The rows come from `changeOrderContractIo.ts`.
 */

export type PriorChangeOrderRow = {
  status: string | null
  total_cents: number | null
}

export type ChangeOrderContractSummary = {
  /** The bid's agreed price, or its bid value when no agreed price is kept; null when the bid holds neither. */
  originalCents: number | null
  /** Signed sum of the change orders the customer already accepted on this bid. */
  previousCents: number
  previousCount: number
  /** This change order's net, or null while the form holds no readable figure. */
  thisCents: number | null
  /** Original plus earlier plus this one; null while the original or this one is unknown. */
  revisedCents: number | null
  /** The number this change order takes on the bid. */
  number: number
}

function dollarsToCents(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.round(n * 100)
}

/** The contract price a change order moves: the agreed price when the bid keeps one, else the bid value. */
export function originalContractCents(bid: { agreed_value?: number | string | null; bid_value?: number | string | null }): number | null {
  return dollarsToCents(bid.agreed_value) ?? dollarsToCents(bid.bid_value)
}

/** A change order the customer signed: only those move the contract price. */
export function isSignedChangeOrder(row: PriorChangeOrderRow): boolean {
  return row.status === 'customer_accepted'
}

export function summarizeChangeOrderContract(input: {
  bid: { agreed_value?: number | string | null; bid_value?: number | string | null }
  prior: ReadonlyArray<PriorChangeOrderRow>
  thisCents: number | null
}): ChangeOrderContractSummary {
  const originalCents = originalContractCents(input.bid)
  const signed = input.prior.filter(isSignedChangeOrder)
  const previousCents = signed.reduce((sum, r) => sum + Math.round(r.total_cents ?? 0), 0)
  const revisedCents = originalCents === null || input.thisCents === null ? null : originalCents + previousCents + input.thisCents
  return {
    originalCents,
    previousCents,
    previousCount: signed.length,
    thisCents: input.thisCents,
    revisedCents,
    number: input.prior.length + 1,
  }
}

/** The same summary with this change order's net set, and the revised price worked out again. */
export function withThisChange(summary: ChangeOrderContractSummary, thisCents: number | null): ChangeOrderContractSummary {
  const revisedCents = summary.originalCents === null || thisCents === null ? null : summary.originalCents + summary.previousCents + thisCents
  return { ...summary, thisCents, revisedCents }
}

/** The label of the earlier-change-orders line, with its count. */
export function previousChangeOrdersLabel(count: number): string {
  return `Earlier signed change orders (${count})`
}

export type ContractSummaryRow = { label: string; cents: number | null; total?: boolean }

/** The four lines of the summary, in the order they add up. The caller draws the cents its own way. */
export function contractSummaryRows(summary: ChangeOrderContractSummary): ContractSummaryRow[] {
  return [
    { label: 'Original contract price', cents: summary.originalCents },
    { label: previousChangeOrdersLabel(summary.previousCount), cents: summary.previousCents },
    { label: 'This change order', cents: summary.thisCents },
    { label: 'Revised contract price', cents: summary.revisedCents, total: true },
  ]
}
