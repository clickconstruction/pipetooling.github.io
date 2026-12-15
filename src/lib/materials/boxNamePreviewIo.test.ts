import { beforeEach, describe, expect, it, vi } from 'vitest'
import { formatErrorMessage } from '../../utils/errorHandling'
import { readBoxNamePreview } from './boxNamePreviewIo'

type Row = Record<string, unknown>
const db = vi.hoisted(() => ({
  office: true, pending: false, anchor: vi.fn(), page: vi.fn(), tables: {} as Record<string, Row[]>,
}))
vi.mock('../supabase', () => ({
  supabase: {
    rpc: async (name: string) => ({ data: name === 'is_office_staff' && db.office, error: null }),
    from(table: string) {
      const filters: Array<(row: Row) => boolean> = []
      const query = {
        select: () => query, order: () => query, single: db.anchor,
        eq: (key: string, value: string) => { filters.push(r => r[key] === value); return query },
        in: (key: string, values: string[]) => { filters.push(r => values.includes(String(r[key]))); return query },
        not: () => query, is: () => query,
        range: (start: number, end: number) => db.page(table, db.tables[table]!.filter(r => filters.every(f => f(r))), start, end),
      }
      return query
    },
  },
}))
vi.mock('../impersonationSession', () => ({ isImpersonationSessionActive: () => false }))
vi.mock('../offline/outboxState', () => ({ outbox: {} }))
vi.mock('./onSiteSend', () => ({ onSiteSender: () => ({}), pendingOnSitePresses: () => db.pending ? ['waiting'] : [] }))

const job = { id: 'a', development_id: 'site' }
const retired = { id: '2', job_id: 'b', label: 'G9', kind: 'box', description: null, retired_at: '2026-11-10', created_at: '2026-11-01' }
const current = [{ id: '1', jobId: 'a', label: 'CONCRETE MIX', kind: 'box' as const, createdAt: '2026-11-01', retiredAt: null }]
const sites = new Map([['a', 'site'], ['b', 'site']])
const read = () => readBoxNamePreview('a', sites, current)
const page = (_table: string, rows: Row[], start: number, end: number) => ({ data: rows.slice(start, end + 1), count: rows.length, error: null })

beforeEach(() => {
  db.office = true
  db.pending = false
  db.tables = {
    jobs_ledger: [job, { ...job, id: 'b' }],
    job_containers: [
      { ...retired, id: '1', job_id: 'a', label: 'CONCRETE MIX', retired_at: null },
      retired, { ...retired, id: '3', label: 'G3', retired_at: null },
    ],
    sticker_runs: [{ id: 'r', job_id: 'b' }],
    box_stickers: [{ id: 's', run_id: 'r', box_name: 'G14' }],
  }
  db.anchor.mockReset().mockResolvedValue({ data: job, error: null })
  db.page.mockReset().mockImplementation(page)
})

describe('all or nothing site read', () => {
  it('uses sibling jobs, retired boxes and named stickers', async () => {
    expect((await read()).rows[0]?.name).toBe('G15')
  })
  it('uses only the job when a fresh row explicitly has no site', async () => {
    const standalone = { ...job, development_id: null }
    db.anchor.mockResolvedValue({ data: standalone, error: null })
    db.tables.jobs_ledger![0] = standalone
    expect((await readBoxNamePreview('a', new Map(), current)).jobs).toEqual([standalone])
    await expect(read()).rejects.toThrow(/changed/)
  })
  it('never falls back to one job for a restricted caller, an unreadable job or missing site field', async () => {
    db.office = false
    await expect(read()).rejects.toThrow(/office access/)
    expect(db.page).not.toHaveBeenCalled()
    db.office = true
    for (const data of [null, { id: 'a' }, { ...job, id: 'wrong' }]) {
      db.anchor.mockResolvedValue({ data, error: null })
      await expect(read()).rejects.toThrow()
    }
  })
  it('withholds the plan when office access is withdrawn during a read', async () => {
    db.anchor.mockImplementation(async () => {
      db.office = false
      return { data: job, error: null }
    })
    await expect(read()).rejects.toThrow(/office access/)
  })
  it('names the site preview in a denied read', async () => {
    db.page.mockReturnValue({ error: { code: '42501', message: 'Read refused' }, data: null, count: null })
    expect(await read().catch(cause => formatErrorMessage(cause, 'Read failed'))).toMatch(/access to this site preview/)
  })
  it('rejects a missing known sibling even when the visible count agrees', async () => {
    db.tables.jobs_ledger = [job]
    await expect(read()).rejects.toThrow(/verify/)
  })
  it.each(['jobs_ledger', 'job_containers', 'sticker_runs', 'box_stickers'])('holds on a short or uncounted %s page', async table => {
    for (const count of [null, 50]) {
      db.page.mockImplementation((t: string, rows: Row[], start: number, end: number) => t === table ? { data: rows, count, error: null } : page(t, rows, start, end))
      await expect(read()).rejects.toThrow()
    }
  })
  it('includes the last page and refuses an error, duplicate, or count change there', async () => {
    db.tables.box_stickers = Array.from({ length: 1001 }, (_, n) => ({ id: 's' + String(n).padStart(4, '0'), run_id: 'r', box_name: n === 1000 ? 'G92' : 'G14' }))
    expect((await read()).rows[0]?.name).toBe('G93')
    for (const change of [{ error: { code: '42501', message: 'No access' } }, { count: 1002 }, { data: [db.tables.box_stickers[0]] }]) {
      db.page.mockImplementation((t: string, rows: Row[], start: number, end: number) => ({ ...page(t, rows, start, end), ...(start ? change : {}) }))
      await expect(read()).rejects.toThrow()
    }
  })
  it('rejects a same-count rename between passes, a stale local job or an unsent press', async () => {
    db.anchor.mockResolvedValueOnce({ data: job, error: null }).mockImplementationOnce(async () => {
      db.tables.job_containers![1] = { ...retired, label: 'G18' }
      return { data: job, error: null }
    })
    await expect(read()).rejects.toThrow(/changed/)
    await expect(readBoxNamePreview('a', sites, [])).rejects.toThrow(/differs/)
    db.pending = true
    await expect(read()).rejects.toThrow(/sync/)
  })
})
