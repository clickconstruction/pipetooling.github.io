/** The read behind a lone job's ask (punch list #439): one read of each table, shaped by the pure rule. Made-up rows. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  bids: [] as Array<Record<string, unknown>>,
  asked: [] as Array<[string, string]>,
  failOn: null as string | null,
  answers: [] as unknown[],
  answersFail: false,
}))
vi.mock('../supabaseEveryRow', () => ({
  everyRow: async (table: string, select: string) => {
    db.asked.push([table, select])
    if (db.failOn === table) throw new Error(`permission denied for table ${table}`)
    return table === 'jobs_ledger' ? db.jobs : db.bids
  },
}))
vi.mock('./placeAnswersIo', () => ({
  readAnswers: async () => {
    if (db.answersFail) throw new Error('refused')
    return db.answers
  },
}))

import { readAddressReach } from './addressReachIo'

const QUARRY = '118 Old Quarry Trl, Sampleton, TX'

beforeEach(() => {
  db.asked = []
  db.failOn = null
  db.answers = []
  db.answersFail = false
  db.jobs = [
    { id: 'j1', job_address: QUARRY, hcp_number: ' 1340 ', click_number: null, gc_customer_id: 'c-1' },
    { id: 'j2', job_address: '118 old quarry trail, sampleton, tx', hcp_number: null, click_number: 2207, gc_customer_id: null },
    { id: 'j3', job_address: '90 Example Ridge Rd, Placeholder, TX', hcp_number: '1401', click_number: null, gc_customer_id: 'c-2' },
    { id: 7, job_address: QUARRY },
  ]
  db.bids = [
    { id: 'b1', address: QUARRY },
    { id: 'b2', address: null },
  ]
})

describe('readAddressReach', () => {
  it('reads each table once and answers the jobs and bids at the address, a job by its own number', async () => {
    expect(await readAddressReach(QUARRY)).toEqual({
      jobs: [
        { id: 'j1', number: '1340', gcCustomerId: 'c-1' },
        { id: 'j2', number: '2207', gcCustomerId: null },
      ],
      bidIds: ['b1'],
    })
    expect(db.asked).toEqual([
      ['jobs_ledger', 'id, job_address, hcp_number, click_number, gc_customer_id'],
      ['bids', 'id, address'],
    ])
  })

  it('still reads the address’s own spelling when the answers are refused', async () => {
    db.answersFail = true
    expect((await readAddressReach(QUARRY)).jobs.map((j) => j.id)).toEqual(['j1', 'j2'])
  })

  it('throws with the reason when a table is refused, so a failed read is never an empty site', async () => {
    db.failOn = 'bids'
    await expect(readAddressReach(QUARRY)).rejects.toThrow('permission denied for table bids')
  })
})
