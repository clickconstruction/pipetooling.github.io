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
import { crewWagesByJob, type MarginCrewDayRow, type MarginCrewHoursRow, type MarginJobCrew, type MarginPayDayRow } from './gcMarginCrew'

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
  if (crewRows.length === 0) return { payAccess: true, byJob: crewWagesByJob({ jobIds: ids, crewRows, hoursRows: [], config: {}, payDays: [] }) }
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
  return { payAccess: true, byJob: crewWagesByJob({ jobIds: ids, crewRows, hoursRows, config, payDays: [...payByName, ...payById] }) }
}
