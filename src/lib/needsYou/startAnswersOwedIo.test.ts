/**
 * The read behind *customers owe us answers*, for who we ask (finding 476): the jobs come in with the GC named on
 * their development, so the line names the person the Schedule look names. The client is a stub that answers each
 * table and keeps what was asked of it. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ tables: {} as Record<string, unknown[]>, selects: {} as Record<string, string[]> }))

vi.mock('../supabase', () => {
  function builder(table: string) {
    const b: Record<string, unknown> = {}
    for (const m of ['eq', 'in', 'is', 'order', 'range', 'limit']) b[m] = () => b
    b.select = (columns: string) => {
      db.selects[table] = [...(db.selects[table] ?? []), columns]
      return b
    }
    b.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => Promise.resolve({ data: db.tables[table] ?? [], error: null, status: 200 }).then(f, r)
    return b
  }
  return { supabase: { from: (table: string) => builder(table) } }
})

import { startAnswersOwedIo } from './startAnswersOwedIo'

const jobRow = (id: string, o: Record<string, unknown> = {}) => ({ id, hcp_number: 'J2101', click_number: null, job_name: 'Heron Point lot 4', job_address: '12 Marsh Road', customer_name: null, development_id: 'dev-1', bid_id: null, developments: { name: 'Heron Point', gc: { name: 'Northgate Builders' } }, gc: null, ...o })

beforeEach(() => {
  db.tables = {}
  db.selects = {}
})

describe('startAnswersOwedIo · who we ask', () => {
  it('reads the GC named on each job’s development, beside the job’s own', async () => {
    db.tables = { start_check_bullets: [{ job_id: 'j1' }, { job_id: 'j2' }, { job_id: 'lone' }], jobs_ledger: [jobRow('j1'), jobRow('j2', { developments: { name: 'Heron Point', gc: null }, gc: { name: 'Tidewater Homes' } }), jobRow('lone', { development_id: null, developments: null, customer_name: 'Pat Alder' })] }
    const sources = await startAnswersOwedIo.fetchSources()
    expect(sources.jobs.map((j) => [j.id, j.siteGcName, j.gcName, j.customerName])).toEqual([
      ['j1', 'Northgate Builders', null, null],
      ['j2', null, 'Tidewater Homes', null],
      ['lone', null, null, 'Pat Alder'],
    ])
    // One read of the jobs, the development's GC embedded in it: no read is added.
    expect(db.selects.jobs_ledger).toEqual(['id, hcp_number, click_number, job_name, job_address, customer_name, development_id, bid_id, developments:development_id(name, gc:gc_customer_id(name)), gc:gc_customer_id(name)'])
  })

  it('with nothing open on them, reads the bullets alone', async () => {
    db.tables = { start_check_bullets: [] }
    const sources = await startAnswersOwedIo.fetchSources()
    expect(sources.jobs).toEqual([])
    expect(Object.keys(db.selects)).toEqual(['start_check_bullets'])
  })
})
