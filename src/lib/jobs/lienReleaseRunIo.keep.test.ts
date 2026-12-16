/**
 * `keepReleaseFacts` reads each release fresh before it writes one fact (finding 819, v2.9239). The database is a
 * stub: what it holds, what was asked of it and what was written are read back off it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { RELEASE_RUN_WORDS } from './lienReleaseRun'
import { keepReleaseFacts } from './lienReleaseRunIo'

const db = vi.hoisted(() => ({
  rows: [] as Array<{ id: string; voided_at: string | null; fields: unknown }>,
  readError: null as { message: string } | null,
  writeErrorFor: '' as string,
  asked: [] as string[][],
  writes: [] as Array<{ id: string; patch: Record<string, unknown> }>,
}))

vi.mock('../supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: (_col: string, ids: string[]) => {
          db.asked.push(ids)
          return Promise.resolve(db.readError ? { data: null, error: db.readError } : { data: db.rows.filter((r) => ids.includes(r.id)), error: null })
        },
      }),
      update: (patch: Record<string, unknown>) => ({
        eq: (_col: string, id: string) => {
          if (db.writeErrorFor === id) return Promise.resolve({ data: null, error: { message: 'permission denied for table job_lien_filings', code: '42501' } })
          db.writes.push({ id, patch })
          return Promise.resolve({ data: null, error: null })
        },
      }),
    }),
  },
}))

afterEach(() => {
  db.rows = []
  db.readError = null
  db.writeErrorFor = ''
  db.asked.length = 0
  db.writes.length = 0
})

// Every name and number here is made up.
const WHO = { by: 'u1', name: 'Alex Rivera', at: '2026-12-02T18:00:00Z' }
const paper = { releasesFilingId: 'a1', paymentDate: '2026-11-20' }

describe('keepReleaseFacts reads each release fresh (finding 819, v2.9239)', () => {
  it('writes the change over the facts the database holds now, not over the screen’s copy', async () => {
    // Another screen kept the instrument number after this one read the release.
    db.rows = [{ id: 'r1', voided_at: null, fields: { ...paper, releaseInstrument: '2026-0431955' } }]
    const out = await keepReleaseFacts([{ releaseId: 'r1', fields: paper }], { notarizedYmd: '2026-12-01' })
    expect(out).toEqual([{ releaseId: 'r1', ok: true, why: null }])
    expect(db.writes).toEqual([{ id: 'r1', patch: { fields: { ...paper, releaseInstrument: '2026-0431955', notarizedYmd: '2026-12-01' } } }])
  })

  it('reads every release in one read', async () => {
    db.rows = [
      { id: 'r1', voided_at: null, fields: paper },
      { id: 'r2', voided_at: null, fields: { ...paper, releasesFilingId: 'a2' } },
    ]
    await keepReleaseFacts([{ releaseId: 'r1', fields: paper }, { releaseId: 'r2', fields: paper }], { printed: WHO })
    expect(db.asked).toEqual([['r1', 'r2']])
    expect(db.writes.map((w) => w.id)).toEqual(['r1', 'r2'])
    expect((db.writes[1]!.patch.fields as Record<string, unknown>).releasesFilingId).toBe('a2')
  })

  it('holds a release voided in the meantime, or gone, with its reason, and keeps going', async () => {
    db.rows = [
      { id: 'r1', voided_at: '2026-12-02T17:00:00Z', fields: paper },
      { id: 'r3', voided_at: null, fields: paper },
    ]
    const out = await keepReleaseFacts([{ releaseId: 'r1', fields: paper }, { releaseId: 'r2', fields: paper }, { releaseId: 'r3', fields: paper }], { notarizedYmd: '2026-12-01' })
    expect(out).toEqual([
      { releaseId: 'r1', ok: false, why: RELEASE_RUN_WORDS.gone },
      { releaseId: 'r2', ok: false, why: RELEASE_RUN_WORDS.gone },
      { releaseId: 'r3', ok: true, why: null },
    ])
    expect(db.writes.map((w) => w.id)).toEqual(['r3'])
    expect(plainWordsFailures(RELEASE_RUN_WORDS.gone)).toEqual([])
  })

  it('writes nothing when the read fails, and names the reason on every row', async () => {
    db.readError = { message: 'permission denied for table job_lien_filings' }
    const out = await keepReleaseFacts([{ releaseId: 'r1', fields: paper }], { notarizedYmd: '2026-12-01' })
    expect(out).toHaveLength(1)
    expect(out[0]!.ok).toBe(false)
    expect(out[0]!.why).toBeTruthy()
    expect(db.writes).toEqual([])
  })

  it('goes past a write that fails and names it', async () => {
    db.rows = [
      { id: 'r1', voided_at: null, fields: paper },
      { id: 'r2', voided_at: null, fields: paper },
    ]
    db.writeErrorFor = 'r1'
    const out = await keepReleaseFacts([{ releaseId: 'r1', fields: paper }, { releaseId: 'r2', fields: paper }], { notarizedYmd: '2026-12-01' })
    expect(out.map((o) => o.ok)).toEqual([false, true])
    expect(db.writes.map((w) => w.id)).toEqual(['r2'])
  })

  it('asks nothing of the database with no rows', async () => {
    expect(await keepReleaseFacts([], { notarizedYmd: '2026-12-01' })).toEqual([])
    expect(db.asked).toEqual([])
  })
})
