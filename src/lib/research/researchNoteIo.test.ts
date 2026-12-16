import { beforeEach, describe, expect, it, vi } from 'vitest'

// Every id and count here is made up.
type Call = { table: string; columns: string; filters: [string, string, unknown][]; order?: [string, boolean]; limit?: number }
type Answer = { data: unknown[] | null; error: { message: string; code?: string } | null }
const db = vi.hoisted(() => ({ calls: [] as Call[], answer: (_call: Call): Answer => ({ data: [], error: null }) }))
vi.mock('../supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: (columns: string) => {
        const call: Call = { table, columns, filters: [] }
        db.calls.push(call)
        return {
          in: (column: string, values: unknown) => {
            call.filters.push(['in', column, values])
            return Promise.resolve(db.answer(call))
          },
          order: (column: string, options: { ascending: boolean }) => {
            call.order = [column, options.ascending]
            return {
              limit: (n: number) => {
                call.limit = n
                return Promise.resolve(db.answer(call))
              },
            }
          },
        }
      },
    }),
  },
}))

import { NOTE_ID_CHUNK, loadLatestResearchRun, loadResearchNotes } from './researchNoteIo'

const note = (id: string) => ({ permit_id: id, builder_key: 'ridgewaybuilders', band: 'want', facts: [], could_not_find: [], line: '', read_at: '2026-12-07T11:45:20Z' })

beforeEach(() => {
  db.calls.length = 0
  db.answer = () => ({ data: [], error: null })
})

describe('the robot’s notes, as the browser reads them (punch list #464, step 4)', () => {
  it('asks for nothing when the deck is empty', async () => {
    expect(await loadResearchNotes([])).toEqual([])
    expect(await loadResearchNotes([''])).toEqual([])
    expect(db.calls).toHaveLength(0)
  })

  it('asks each permit once, a hundred a request, and hands back every note', async () => {
    const ids = Array.from({ length: NOTE_ID_CHUNK * 2 + 5 }, (_, i) => `p${i}`)
    db.answer = (call) => ({ data: ((call.filters[0]?.[2] ?? []) as string[]).slice(0, 2).map(note), error: null })
    const rows = await loadResearchNotes([...ids, 'p0', 'p1'])
    expect(db.calls.map((c) => c.table)).toEqual(['permit_research_notes', 'permit_research_notes', 'permit_research_notes'])
    expect(db.calls.map((c) => (c.filters[0]?.[2] as string[]).length)).toEqual([NOTE_ID_CHUNK, NOTE_ID_CHUNK, 5])
    expect(db.calls[0]?.filters[0]?.slice(0, 2)).toEqual(['in', 'permit_id'])
    expect(db.calls[0]?.columns).toBe('permit_id, builder_key, band, facts, could_not_find, line, read_at')
    expect(rows.map((r) => r.permit_id)).toEqual(['p0', 'p1', 'p100', 'p101', 'p200', 'p201'])
  })

  it('reads a table that is not pushed yet as no note', async () => {
    db.answer = () => ({ data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.permit_research_notes' in the schema cache" } })
    expect(await loadResearchNotes(['p1'])).toEqual([])
  })

  it('a read that is refused says what was being read and why', async () => {
    db.answer = () => ({ data: null, error: { code: '42501', message: 'permission denied for table permit_research_notes' } })
    await expect(loadResearchNotes(['p1'])).rejects.toThrow(/^Could not read the robot's notes: \S/)
  })

  it('reads the newest run, one row', async () => {
    const row = { ran_at: '2026-12-07T11:45:20Z', want: 12, want_read: 12, acceptable: 41, acceptable_read: 30, not_fit: 9, ms: 4200, error: null }
    db.answer = () => ({ data: [row], error: null })
    expect(await loadLatestResearchRun()).toEqual(row)
    expect(db.calls[0]).toMatchObject({ table: 'permit_research_runs', order: ['ran_at', false], limit: 1 })
  })

  it('says no run before the first one, and before the table is pushed', async () => {
    expect(await loadLatestResearchRun()).toBeNull()
    db.answer = () => ({ data: null, error: { code: '42P01', message: 'relation "public.permit_research_runs" does not exist' } })
    expect(await loadLatestResearchRun()).toBeNull()
  })

  it('a run read that is refused says why', async () => {
    db.answer = () => ({ data: null, error: { code: '42501', message: 'permission denied for table permit_research_runs' } })
    await expect(loadLatestResearchRun()).rejects.toThrow(/^Could not read the robot's last run: \S/)
  })
})
