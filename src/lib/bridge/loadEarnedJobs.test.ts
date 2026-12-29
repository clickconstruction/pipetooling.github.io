import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { loadVectorDaysInputs } from './loadVectorDays'
import { fieldPaceByHours } from './fieldPace'
import { byJobLabel, loadEarnedJobs, type BridgeJobRow } from './loadBridgeData'

/**
 * v2.5983: the jobs read in `loadEarnedJobs` has no ORDER BY, so a dev's read and the weekly send's (as the service role)
 * came back in different orders and the Monday sheet's "Price jobs …" move named different jobs on the page and in the
 * mail. The loader now returns the jobs in job-number order, whatever order the rows arrive in.
 */
type Row = { id: string; job_name: string | null; hcp_number: string | null; click_number: string | null; revenue: number | null; pct_complete: number | null; status: string }
function fakeDb(jobRows: Row[], sessions: unknown[] = []) {
  return {
    from(table: string) {
      let data = table === 'jobs_ledger' ? jobRows : table === 'clock_sessions' ? sessions : []
      const builder: unknown = new Proxy(
        {},
        {
          get(_t, prop) {
            if (prop === 'then') return (resolve: (v: unknown) => void) => resolve({ data, error: null })
            if (table === 'clock_sessions' && ['gte', 'lte', 'is', 'not'].includes(String(prop))) {
              return (column: string, value: string | null) => {
                data = data.filter((row) => {
                  const field = (row as Record<string, string | null>)[column]
                  if (prop === 'is') return field == null
                  if (prop === 'not') return field != null
                  return field && value && (prop === 'gte' ? field >= value : field <= value)
                })
                return builder
              }
            }
            return () => builder
          },
        },
      )
      return builder
    },
  } as unknown as SupabaseClient<Database>
}
const row = (id: string, number: string, name: string): Row => ({ id, job_name: name, hcp_number: number, click_number: null, revenue: null, pct_complete: null, status: 'working' })
const rows = [row('a', '1086', 'Blythe Emery sink drain'), row('b', '1024', 'Lennox install'), row('c', '999', 'Small service call'), row('d', '1075', 'DLF Line Repair'), row('e', '1017', 'Tarrow concrete')]

describe('loadEarnedJobs returns its jobs in job-number order (v2.5983)', () => {
  it('whatever order the rows arrive in, the jobs and the earned-revenue jobs come out the same', async () => {
    const one = await loadEarnedJobs(fakeDb(rows), rows.map((r) => r.id))
    const two = await loadEarnedJobs(fakeDb([...rows].reverse()), rows.map((r) => r.id))
    const labels = one.jobs.map((j) => j.label)
    expect(labels).toEqual(['999 Small service call', '1017 Tarrow concrete', '1024 Lennox install', '1075 DLF Line Repair', '1086 Blythe Emery sink drain'])
    expect(two.jobs.map((j) => j.label)).toEqual(labels)
    expect(two.earnedJobs.map((j) => j.id)).toEqual(one.earnedJobs.map((j) => j.id))
  })

  it('compares the numbers as numbers, and breaks a tie on the id', () => {
    const job = (id: string, label: string): BridgeJobRow => ({ id, label, revenueUsd: null, pctComplete: null, status: 'working' })
    expect([job('x', '1017 B'), job('y', '999 A')].sort(byJobLabel).map((j) => j.label)).toEqual(['999 A', '1017 B'])
    expect([job('z', '1017 A'), job('y', '1017 A')].sort(byJobLabel).map((j) => j.id)).toEqual(['y', 'z'])
  })
})

it('prices all closed hours against one earned amount, independent of zoom and approval', async () => {
  const jobs = [
    { ...row('a', '1', 'Finished'), revenue: 900, status: 'paid' },
    { ...row('b', '2', 'Started'), revenue: 1200, pct_complete: 25 },
  ]
  const shift = (id: string, date: string, approved: boolean) => ({
    job_ledger_id: id, user_id: 'u', work_date: date, approved_at: approved ? date : null,
    clocked_in_at: date + 'T09:00:00Z', clocked_out_at: date + 'T12:00:00Z',
  })
  const shifts = [shift('a', '2026-09-20', false), shift('a', '2026-10-01', true), shift('a', '2026-10-08', false), shift('b', '2026-10-08', false)]
  const args = { start: '2026-10-01', end: '2026-10-10', todayYmd: '2026-10-10', officeJobLedgerId: null, zzTestJobIds: null }
  const read = await loadVectorDaysInputs(fakeDb(jobs, shifts), args)
  expect(read.ratePerHourByJob.get('a')).toBe(100)
  expect(read.approvedRatePerHourByJob?.get('a')).toBe(300)
  expect(read.priorRatePerHourByJob.get('a')).toBe(150)
  expect(read.priorApprovedRatePerHourByJob?.get('a')).toBe(300)
  expect(read.ratePerHourByJob.get('b')).toBe(100)
  expect(read.approvedRatePerHourByJob?.has('b')).toBe(false)
  expect(read.sessions).toHaveLength(3)
  const pace = (windowStart: string, inputs = read) => fieldPaceByHours({ ...inputs, todayYmd: args.todayYmd, windowStart, weeks: 1 })
  expect(pace(args.start)).toMatchObject({ earnedPerWeekUsd: 900, approvedEarnedPerWeekUsd: 900, pendingHours: 6 })
  const wide = await loadVectorDaysInputs(fakeDb(jobs, [
    ...shifts,
    { ...shifts[0], rejected_at: args.end },
    { ...shifts[0], revoked_at: args.end },
    { ...shifts[0], clocked_out_at: null },
  ]), { ...args, start: '2026-09-20' })
  expect(pace('2026-09-20', wide)?.earnedPerWeekUsd).toBe(1200)
  expect(wide.ratePerHourByJob).toEqual(read.ratePerHourByJob)
  const approved = await loadEarnedJobs(fakeDb(jobs, shifts), ['a', 'b'])
  expect(approved.earnedJobs.map((j) => j.lifetimeHours)).toEqual([3, 0])
  const after = await loadVectorDaysInputs(fakeDb(jobs, shifts.map((s) => ({ ...s, approved_at: args.end }))), args)
  expect(after.ratePerHourByJob).toEqual(read.ratePerHourByJob)
  expect(after.approvedRatePerHourByJob).toEqual(read.ratePerHourByJob)
})
