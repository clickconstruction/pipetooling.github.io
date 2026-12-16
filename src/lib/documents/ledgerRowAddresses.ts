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

/** An agreement is at the site its paper names, or else at its job's address. A paper that names a development alone has no address. */
export const agreementRowAddresses = (row: { site_address?: MaybeText; job_address?: MaybeText }): ReadonlyArray<MaybeText> => [(row.site_address ?? '').trim() ? row.site_address : row.job_address]

type MaybeId = string | null | undefined
type Thing = { kind: 'job' | 'bid'; id: MaybeId }

/** A photo hangs off its job or its bid. A task card's photo hangs off neither. */
export const photoRowThings = (row: { job_id?: MaybeId; bid_id?: MaybeId }): ReadonlyArray<Thing> => [
  { kind: 'job', id: row.job_id },
  { kind: 'bid', id: row.bid_id },
]

/** A painted map hangs off its job. A development's map, and one on no job, has no address of its own. */
export const paintedMapRowThings = (row: { jobId?: MaybeId }): ReadonlyArray<Thing> => [{ kind: 'job', id: row.jobId }]

/** A sent copy hangs off the jobs and the bid it is about. */
export const sentCopyLineThings = (line: { row: { jobIds?: ReadonlyArray<MaybeId> | null; bidId?: MaybeId } }): ReadonlyArray<Thing> => [...(line.row.jobIds ?? []).map((id): Thing => ({ kind: 'job', id })), { kind: 'bid', id: line.row.bidId }]

/** A ledger row's key in its list. */
export const ledgerRowId = (row: { id: string }): string => row.id
