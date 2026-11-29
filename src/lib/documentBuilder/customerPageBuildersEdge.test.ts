/**
 * What `customer-portal` answers for the builders on a GC's page, since step 10 (punch list #404): each says whether
 * the GC may send their picks from it and the day they last did. The reader is the function's own file, run over the
 * fake database of `src/test/edgeFakeDb.ts`. Every name is made up.
 *
 * The two new reads stand apart from the builder's own, so a database that has neither the column nor the table yet,
 * as before the migration's push, still shows the builder to look at.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient, makeFakeDb, type FakeDb } from '../../test/edgeFakeDb'
import { customerPageBuilders } from '../../../supabase/functions/_shared/documentBuilderCustomerPage'
import { customerBuildersFrom } from './customerPageBuilders'
import { SECRECY_PAPER_FIXTURE } from './secrecyPaper.fixture'

const NORTHGATE = 'cust-northgate'
const JOBS = [{ id: 'job-pike', label: 'Pike Street clinic · Job 1180' }]
let db: FakeDb

/** The fake's client, with the reads named in `broken` answering a refusal. A read is named by its table and the columns it asks for. */
function admin(broken: ReadonlyArray<string> = []) {
  const client = fakeClient(db, {}, () => null)
  return {
    from: (name: string) => {
      const real = client.from(name) as Record<string, (...args: unknown[]) => unknown>
      return {
        select: (columns: string) => {
          if (!broken.includes(`${name}:${columns}`)) return real.select!(columns)
          const answer = { data: null, error: { message: `${name} has no ${columns}` } }
          const chain: Record<string, unknown> = {}
          for (const m of ['eq', 'in', 'is', 'order', 'limit']) chain[m] = () => chain
          chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(answer).then(resolve)
          return chain
        },
      }
    },
  }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db = makeFakeDb()
  db.tables.document_builders = [{ key: 'sub-nda', revision: 2, published: JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE)), gc_picks: true }]
  db.tables.document_builder_sends = [
    { id: 'send-all', builder_key: 'sub-nda', customer_id: NORTHGATE, sheet_id: null, taken_off_at: null, about_job_id: null, opened_at: '2026-11-21T18:00:00Z', opened_revision: 2 },
    { id: 'send-other', builder_key: 'sub-nda', customer_id: 'cust-other', sheet_id: null, taken_off_at: null, about_job_id: null, opened_at: null, opened_revision: null },
  ]
  db.tables.document_builder_picks = [
    { id: 'p1', send_id: 'send-all', sent_at: '2026-11-22T16:00:00Z' },
    { id: 'p2', send_id: 'send-all', sent_at: '2026-11-25T03:30:00Z' },
    { id: 'p3', send_id: 'send-other', sent_at: '2026-11-27T16:00:00Z' },
  ]
})

describe('the builders on a GC’s page, with what step 10 adds', () => {
  it('says the GC may send picks, and the office’s day of their newest send', async () => {
    const got = await customerPageBuilders(admin(), NORTHGATE, JOBS)
    expect(got).toHaveLength(1)
    // 03:30 UTC on the 25th is the evening of the 24th at the office.
    expect(got[0]).toMatchObject({ sendId: 'send-all', builderKey: 'sub-nda', revision: 2, opened: true, changed: false, canSendPicks: true, picksSentOn: '2026-11-24' })
    // The page reads it as sent.
    expect(customerBuildersFrom(got)[0]).toMatchObject({ canSendPicks: true, picksSentOn: '2026-11-24' })
  })

  it('says no day for a GC who never sent any', async () => {
    db.tables.document_builder_picks = db.tables.document_builder_picks!.filter((p) => p.send_id !== 'send-all')
    expect((await customerPageBuilders(admin(), NORTHGATE, JOBS))[0]).toMatchObject({ canSendPicks: true, picksSentOn: null })
  })

  it('a builder that is to look at says so, and no earlier send is said or read', async () => {
    db.tables.document_builders![0]!.gc_picks = false
    expect((await customerPageBuilders(admin(), NORTHGATE, JOBS))[0]).toMatchObject({ canSendPicks: false, picksSentOn: null })
    expect(db.calls.filter((c) => c.includes('document_builder_picks'))).toEqual([])
  })

  it('a database with no switch yet still shows the builder, to look at', async () => {
    const got = await customerPageBuilders(admin(['document_builders:key, gc_picks']), NORTHGATE, JOBS)
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ sendId: 'send-all', opened: true, canSendPicks: false, picksSentOn: null })
  })

  it('a database with no picks table yet still shows the builder and its press, with no earlier day', async () => {
    const got = await customerPageBuilders(admin(['document_builder_picks:send_id, sent_at']), NORTHGATE, JOBS)
    expect(got[0]).toMatchObject({ canSendPicks: true, picksSentOn: null })
  })

  it('reads none of it for a customer who was sent nothing', async () => {
    expect(await customerPageBuilders(admin(), 'cust-nobody', JOBS)).toEqual([])
    expect(db.calls).toEqual(['select document_builder_sends'])
  })
})
