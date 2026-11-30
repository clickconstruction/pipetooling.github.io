/**
 * Where a row of a Documents ledger is, for the sort by address (punch list #456, step 8). No ledger keeps a key
 * beside its address, so each says here which address, or addresses, its row carries, and `addresses/byAddress.ts`
 * works the key out. A row with none stands under **No address**.
 *
 * Each function is written once, at module scope, since the sort reads it on every draw.
 *
 * Pure: no React, no supabase.
 */

type MaybeText = string | null | undefined

/** A job is at its own address. */
export const jobRowAddresses = (row: { job_address?: MaybeText }): ReadonlyArray<MaybeText> => [row.job_address]

/** A bid is at its own address. */
export const bidRowAddresses = (row: { address?: MaybeText }): ReadonlyArray<MaybeText> => [row.address]

/** An estimate is at the address it names, or else at its linked job's. Its customer's address is not where the work is. */
export const estimateRowAddresses = (row: { for_address?: MaybeText; jobs_ledger?: { job_address?: MaybeText } | null }): ReadonlyArray<MaybeText> => [(row.for_address ?? '').trim() ? row.for_address : row.jobs_ledger?.job_address]

/**
 * A supply invoice is at the address of each job it is allocated to. One split over two jobs is at both, and one
 * allocated to no job is at none.
 */
export const supplyInvoiceRowAddresses = (row: { supply_house_invoice_job_allocations?: ReadonlyArray<{ jobs_ledger?: { job_address?: MaybeText } | null }> | null }): ReadonlyArray<MaybeText> =>
  (Array.isArray(row.supply_house_invoice_job_allocations) ? row.supply_house_invoice_job_allocations : []).map((a) => a.jobs_ledger?.job_address ?? null)

/** A ledger row's key in its list. */
export const ledgerRowId = (row: { id: string }): string => row.id
