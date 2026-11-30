/**
 * Documents → **Find by address…** (punch list #456, step 8): the reads. Each list is asked for the rows at the
 * picked address by the ids of the jobs and bids there, forty a request, so nothing is cut by a list's newest rows.
 * Estimates also name an address of their own, so every estimate's address is read, light, and matched by the rule
 * in `addressGather.ts`. Row security decides what the reader sees, as on each list's own pill.
 *
 * The papers come from the Agreements list's own read (`readAgreements`), asked for the address's keys, its
 * development and its jobs, across every kind and every state. A role the Agreements pill is closed to is not asked.
 * A supply invoice is found through its allocations to the address's jobs, a photo through its job or bid, and a
 * painted map through its job or the address's development.
 *
 * Browser io, not pure. Every read throws with its reason.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { idRuns, type AddressScope } from '../addresses/byAddress'
import { everyRow } from '../supabaseEveryRow'
import { GATHER_PHOTOS_MAX, estimateIsAtAddress, type GatherBid, type GatherEstimate, type GatherJob, type GatherMap, type GatherPhoto, type GatherSupplyInvoice } from './addressGather'
import { agreementsSiteAsked, type AgreementRow, type AgreementsReader } from './agreementsLedger'
import { readAgreements } from './agreementsLedgerIo'

const db = supabase as unknown as SupabaseClient

export type AddressGatherRead = {
  jobs: GatherJob[]
  bids: GatherBid[]
  estimates: GatherEstimate[]
  /** Null for a reader the Agreements pill is closed to: they were not asked for. */
  agreements: AgreementRow[] | null
  invoices: GatherSupplyInvoice[]
  photos: GatherPhoto[]
  maps: GatherMap[]
}

/** The most papers one address's gather lists. */
export const GATHER_AGREEMENTS_MAX = 200

const JOB_COLUMNS = 'id, hcp_number, click_number, job_name, job_address, status, updated_at'
const BID_COLUMNS = 'id, bid_number, project_name, address, outcome, bid_date_sent, updated_at'
const ESTIMATE_COLUMNS = 'id, estimate_number, title, status, for_address, job_ledger_id, bid_id, total_cents, updated_at'

/** A table's rows whose `column` is one of `ids`, forty ids a request, the requests one after the other. */
async function rowsIn<T>(table: string, columns: string, column: string, ids: ReadonlyArray<string>, name: string, most?: number): Promise<T[]> {
  const out: T[] = []
  for (const run of idRuns(ids)) {
    const rows = await withSupabaseRetry<unknown[]>(async () => {
      const ask = db.from(table).select(columns).in(column, run)
      return most ? await ask.limit(most) : await ask
    }, name)
    out.push(...((rows ?? []) as T[]))
  }
  return out
}

const rowsById = <T,>(table: string, columns: string, ids: ReadonlyArray<string>, name: string): Promise<T[]> => rowsIn<T>(table, columns, 'id', ids, name)

/** The supply invoices allocated to the address's jobs, each once, with its house's name. */
async function readSupplyInvoices(jobIds: ReadonlyArray<string>): Promise<GatherSupplyInvoice[]> {
  const allocations = await rowsIn<{ invoice_id: string | null }>('supply_house_invoice_job_allocations', 'invoice_id, job_id', 'job_id', jobIds, 'documents by address: supply allocations')
  const ids = [...new Set(allocations.map((a) => a.invoice_id ?? '').filter(Boolean))]
  type Row = Omit<GatherSupplyInvoice, 'house'> & { supply_houses?: { name?: string | null } | Array<{ name?: string | null }> | null }
  const rows = await rowsById<Row>('supply_house_invoices', 'id, invoice_number, invoice_date, amount, is_paid, link, purchase_order_number, supply_houses(name)', ids, 'documents by address: supply invoices')
  return rows.map(({ supply_houses, ...invoice }) => ({ ...invoice, house: (Array.isArray(supply_houses) ? supply_houses[0]?.name : supply_houses?.name) ?? null }))
}

/** What each photo at the address is on and when it was taken, a thousand at most. */
async function readPhotos(scope: AddressScope): Promise<GatherPhoto[]> {
  const columns = 'job_id, bid_id, taken_at'
  const [onJobs, onBids] = await Promise.all([
    rowsIn<GatherPhoto>('uploaded_photos', columns, 'job_id', scope.jobIds, 'documents by address: job photos', GATHER_PHOTOS_MAX),
    rowsIn<GatherPhoto>('uploaded_photos', columns, 'bid_id', scope.bidIds, 'documents by address: bid photos', GATHER_PHOTOS_MAX),
  ])
  return [...onJobs, ...onBids].slice(0, GATHER_PHOTOS_MAX)
}

/** The painted maps of the address's jobs, and of its development, each once. */
async function readMaps(scope: AddressScope): Promise<GatherMap[]> {
  const columns = 'id, name, created_at, job_id, development_id'
  const developmentId = scope.development?.id ?? null
  const [ofJobs, ofDevelopment] = await Promise.all([
    rowsIn<GatherMap>('painted_maps', columns, 'job_id', scope.jobIds, 'documents by address: painted maps'),
    developmentId ? withSupabaseRetry<unknown[]>(async () => await db.from('painted_maps').select(columns).eq('development_id', developmentId), 'documents by address: development maps') : Promise.resolve([]),
  ])
  const seen = new Set<string>()
  return [...ofJobs, ...((ofDevelopment ?? []) as GatherMap[])].filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
}

/** The papers at the address across every kind and state, or null for a reader who is not asked. An address with no key, job or development has none. */
async function readPapers(scope: AddressScope, reader: AgreementsReader | null): Promise<AgreementRow[] | null> {
  if (!reader) return null
  const site = { keys: scope.keys, developmentId: scope.development?.id ?? null, jobIds: scope.jobIds }
  // An ask that names nothing would answer every paper on file: such an address has none.
  if (!agreementsSiteAsked(site)) return []
  const read = await readAgreements({ kind: 'all', state: 'any', typed: '', limit: GATHER_AGREEMENTS_MAX, reader, site })
  return read.rows
}

/**
 * Everything at an address: its jobs, its bids, the estimates that name it or are for one of them, its papers, its
 * supply invoices, its photos and its painted maps. `reader` is who reads the Agreements list, or null for a role
 * that list is closed to.
 */
export async function readAddressGather(scope: AddressScope, reader: AgreementsReader | null): Promise<AddressGatherRead> {
  const [jobs, bids, estimates, agreements, invoices, photos, maps] = await Promise.all([
    rowsById<GatherJob>('jobs_ledger', JOB_COLUMNS, scope.jobIds, 'documents by address: jobs'),
    rowsById<GatherBid>('bids', BID_COLUMNS, scope.bidIds, 'documents by address: bids'),
    everyRow('estimates', ESTIMATE_COLUMNS),
    readPapers(scope, reader),
    readSupplyInvoices(scope.jobIds),
    readPhotos(scope),
    readMaps(scope),
  ])
  return { jobs, bids, estimates: (estimates as unknown as GatherEstimate[]).filter((e) => estimateIsAtAddress(e, scope)), agreements, invoices, photos, maps }
}
