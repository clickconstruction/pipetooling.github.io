/**
 * A GC's margin report (punch list #485, step 5): the read behind our crew's wages on a GC's jobs.
 *
 * It reads pay, so it asks first whether the reader may (`has_payroll_access()`: a dev, the controller and a
 * master approved for pay). A reader who may not gets `payAccess: false` and no wages, never hours priced at
 * nothing: the page then says the wages are not counted. Everything after that runs under the reader's own row
 * policies, on tables the Job window, People → Pay and the pay reports already read for that reader. No new
 * call on the database.
 *
 * The crew days are read as the Development page reads them (`developments/fetchSiteLabor.ts`): one paged read a
 * job, six at a time, by containment. Then the recorded hours and the pay reports' days for those people on
 * those days, chunked by day, and one read of the pay setup. Throws on a failed read, never an empty one.
 */
import { fetchLaborPayConfigMap, hoursFrom, resolveRecordedHoursTable } from '../../utils/teamLabor'
import { supabase } from '../supabase'
import { fetchAllRows, fetchAllRowsChunkedIn } from '../supabasePaging'
import { crewWagesByBid, crewWagesByJob, type MarginCrewBidDayRow, type MarginCrewDayRow, type MarginCrewHoursRow, type MarginJobCrew, type MarginPayDayRow } from './gcMarginCrew'
import type { MarginLedgerBid } from './gcMarginBids'
import type { LaborPayConfig } from '../../utils/teamLabor'

const CREW_READS_AT_ONCE = 6
const DAY_CHUNK = { chunkSize: 120, parallel: 3 }

type Paged<T> = PromiseLike<{ data: T[] | null; error: null }>

export type GcMarginCrewRead = { payAccess: false } | { payAccess: true; byJob: Map<string, MarginJobCrew> }

export async function fetchGcMarginCrew(jobIds: ReadonlyArray<string>): Promise<GcMarginCrewRead> {
  const access = await supabase.rpc('has_payroll_access')
  if (access.error) throw access.error
  if (access.data !== true) return { payAccess: false }
  const ids = [...new Set(jobIds)]
  const crewRows: MarginCrewDayRow[] = []
  for (let i = 0; i < ids.length; i += CREW_READS_AT_ONCE) {
    const results = await Promise.all(
      ids.slice(i, i + CREW_READS_AT_ONCE).map((id) =>
        fetchAllRows<MarginCrewDayRow>(
          (from, to) =>
            supabase
              .from('people_crew_jobs')
              .select('work_date, person_name, person_id, job_assignments')
              .contains('job_assignments', JSON.stringify([{ job_id: id }]))
              .order('work_date')
              .order('person_name')
              .range(from, to) as unknown as Paged<MarginCrewDayRow>,
          'margin report: crew days',
        ),
      ),
    )
    for (const rows of results) crewRows.push(...rows)
  }
  const pay = await fetchPayOfCrewDays(crewRows)
  return { payAccess: true, byJob: crewWagesByJob({ jobIds: ids, crewRows, ...pay }) }
}

type CrewDayKey = { work_date: string; person_name: string; person_id: string | null }

/** The recorded hours, the pay setup and the pay reports' days behind these crew days. Nothing is read for no days. */
async function fetchPayOfCrewDays(crewRows: ReadonlyArray<CrewDayKey>): Promise<{ hoursRows: MarginCrewHoursRow[]; config: Record<string, LaborPayConfig>; payDays: MarginPayDayRow[] }> {
  if (crewRows.length === 0) return { hoursRows: [], config: {}, payDays: [] }
  const persons = [...new Set(crewRows.map((r) => r.person_name))]
  const personIds = [...new Set(crewRows.map((r) => r.person_id).filter((id): id is string => !!id))]
  const dates = [...new Set(crewRows.map((r) => r.work_date))].sort()
  const table = await resolveRecordedHoursTable(supabase)
  const PAY_DAY_SELECT = 'person_name, person_id, work_date, rate_at_time, job_rate'
  const [hoursRows, config, payById, payByName] = await Promise.all([
    fetchAllRowsChunkedIn<MarginCrewHoursRow, string>(
      dates,
      (chunk, from, to) =>
        hoursFrom(supabase, table)
          .select('person_name, person_id, work_date, hours')
          .in('person_name', persons)
          .in('work_date', chunk)
          .order('work_date')
          .order('person_name')
          .range(from, to) as unknown as Paged<MarginCrewHoursRow>,
      'margin report: crew hours',
      DAY_CHUNK,
    ),
    fetchLaborPayConfigMap(supabase, persons),
    // A pay report's day carries the person's id since the roster was keyed by it. An older day carries the name alone.
    personIds.length === 0
      ? Promise.resolve([] as MarginPayDayRow[])
      : fetchAllRowsChunkedIn<MarginPayDayRow, string>(
          dates,
          (chunk, from, to) =>
            supabase.from('pay_stub_days').select(PAY_DAY_SELECT).in('person_id', personIds).in('work_date', chunk).order('created_at').order('id').range(from, to) as unknown as Paged<MarginPayDayRow>,
          'margin report: pay of the day',
          DAY_CHUNK,
        ),
    fetchAllRowsChunkedIn<MarginPayDayRow, string>(
      dates,
      (chunk, from, to) =>
        supabase.from('pay_stub_days').select(PAY_DAY_SELECT).is('person_id', null).in('person_name', persons).in('work_date', chunk).order('created_at').order('id').range(from, to) as unknown as Paged<MarginPayDayRow>,
      'margin report: pay of the day, by name',
      DAY_CHUNK,
    ),
  ])
  return { hoursRows, config, payDays: [...payByName, ...payById] }
}

// ---------- The cost of bidding their work (the card's call 4) ----------

export type GcMarginBidsRead = { payAccess: false } | { payAccess: true; bids: MarginLedgerBid[]; byBid: Map<string, MarginJobCrew> }

type BidRow = { id: string; project_name: string | null; outcome: string | null; bid_date_sent: string | null; created_at: string | null; service_type_id: string | null }
const BID_SELECT = 'id, project_name, outcome, bid_date_sent, created_at, service_type_id'

/**
 * A GC's bids with the hours clocked on each and what they cost. The bids are the company's own, the ones sent to
 * it among others, and the ones that name a builder of its name. Pay again, so the same question comes first.
 * The crew's bid days are one small table, read whole and paged. Throws on a failed read.
 */
export async function fetchGcMarginBids(company: { id: string; name: string | null }): Promise<GcMarginBidsRead> {
  const access = await supabase.rpc('has_payroll_access')
  if (access.error) throw access.error
  if (access.data !== true) return { payAccess: false }
  const name = (company.name ?? '').trim()
  const [own, sentTo, builders, trades] = await Promise.all([
    fetchAllRows<BidRow>((from, to) => supabase.from('bids').select(BID_SELECT).eq('customer_id', company.id).order('id').range(from, to) as unknown as Paged<BidRow>, 'margin report: bids'),
    fetchAllRows<{ bid_id: string }>((from, to) => supabase.from('bid_gcs').select('bid_id, id').eq('customer_id', company.id).order('id').range(from, to) as unknown as Paged<{ bid_id: string }>, 'margin report: bids sent to the GC'),
    name
      ? fetchAllRows<{ id: string }>((from, to) => supabase.from('bids_gc_builders').select('id').ilike('name', name.replace(/[%_\\]/g, '\\$&')).order('id').range(from, to) as unknown as Paged<{ id: string }>, 'margin report: builders of that name')
      : Promise.resolve([] as { id: string }[]),
    fetchAllRows<{ id: string; name: string | null }>((from, to) => supabase.from('service_types').select('id, name').order('id').range(from, to) as unknown as Paged<{ id: string; name: string | null }>, 'margin report: trades'),
  ])
  const have = new Set(own.map((b) => b.id))
  const moreIds = [...new Set(sentTo.map((r) => r.bid_id))].filter((id) => !have.has(id))
  const [bySent, byBuilder] = await Promise.all([
    fetchAllRowsChunkedIn<BidRow, string>(moreIds, (chunk, from, to) => supabase.from('bids').select(BID_SELECT).in('id', chunk).order('id').range(from, to) as unknown as Paged<BidRow>, 'margin report: bids sent to the GC, read'),
    fetchAllRowsChunkedIn<BidRow, string>(builders.map((b) => b.id), (chunk, from, to) => supabase.from('bids').select(BID_SELECT).in('gc_builder_id', chunk).order('id').range(from, to) as unknown as Paged<BidRow>, 'margin report: bids by builder'),
  ])
  const tradeName = new Map(trades.map((t) => [t.id, t.name]))
  const byId = new Map<string, MarginLedgerBid>()
  for (const b of [...own, ...bySent, ...byBuilder]) if (!byId.has(b.id)) byId.set(b.id, { id: b.id, project_name: b.project_name, outcome: b.outcome, bid_date_sent: b.bid_date_sent, created_at: b.created_at, trade: (b.service_type_id ? tradeName.get(b.service_type_id) : null) ?? null })
  const bids = [...byId.values()]
  if (bids.length === 0) return { payAccess: true, bids, byBid: new Map() }
  const all = await fetchAllRows<MarginCrewBidDayRow>(
    (from, to) => supabase.from('people_crew_bids').select('work_date, person_name, person_id, bid_assignments').order('work_date').order('person_name').range(from, to) as unknown as Paged<MarginCrewBidDayRow>,
    'margin report: bid days',
  )
  const crewRows = all.filter((r) => Array.isArray(r.bid_assignments) && r.bid_assignments.some((a) => byId.has(a.bid_id)))
  const pay = await fetchPayOfCrewDays(crewRows)
  return { payAccess: true, bids, byBid: crewWagesByBid({ bidIds: bids.map((b) => b.id), crewRows, ...pay }) }
}
