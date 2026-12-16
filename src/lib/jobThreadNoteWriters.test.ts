import { describe, expect, it, vi } from 'vitest'
import type { JobThreadNoteRow } from './jobThreadActivityItem'

vi.mock('./supabase', () => ({ supabase: { from: () => ({}), rpc: async () => ({ data: [], error: null }) } }))

import { bareThreadWriterIds, nameBareThreadWriters, withThreadWriterNames } from './jobThreadNoteWriters'
import { lastNoteWords } from './jobs/jobWindowCrewPhone'

const row = (id: string, by: string | null | undefined, name: string | null): JobThreadNoteRow => ({
  id,
  body: 'ZZ Test note, please ignore',
  created_at: '2026-12-11T18:00:00.000Z',
  author: name === null ? null : { name },
  author_user_id: by,
})

describe('bareThreadWriterIds (finding 1105)', () => {
  it('lists each bare writer once, and no named one', () => {
    expect(bareThreadWriterIds([row('n1', 'u-office', null), row('n2', 'u-me', 'Sam Field'), row('n3', 'u-office', null), row('n4', 'u-dev', '  ')])).toEqual(['u-office', 'u-dev'])
  })

  it('asks for no row that carries no writer id', () => {
    expect(bareThreadWriterIds([row('n1', null, null), row('n2', undefined, null)])).toEqual([])
  })
})

describe('withThreadWriterNames', () => {
  it('names the bare rows, keeps a name the read gave, and leaves an unnamed writer bare', () => {
    const out = withThreadWriterNames(
      [row('n1', 'u-office', null), row('n2', 'u-me', 'Sam Field'), row('n3', 'u-gone', null)],
      [{ id: 'u-office', name: ' Rosa Office ' }, { id: 'u-me', name: 'Other Name' }, { id: 'u-gone', name: null }],
    )
    expect(out.map((r) => r.author?.name ?? null)).toEqual(['Rosa Office', 'Sam Field', null])
  })
})

describe('nameBareThreadWriters', () => {
  it('asks the names function for the bare writers alone, once, and names their notes', async () => {
    const ask = vi.fn(async (ids: string[]) => ids.map((id) => ({ id, name: id === 'u-office' ? 'Rosa Office' : null })))
    const out = await nameBareThreadWriters([row('n1', 'u-office', null), row('n2', 'u-me', 'Sam Field'), row('n3', 'u-office', null)], ask)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(ask).toHaveBeenCalledWith(['u-office'])
    expect(out.map((r) => r.author?.name ?? null)).toEqual(['Rosa Office', 'Sam Field', 'Rosa Office'])
  })

  it('makes no ask when every writer is named', async () => {
    const ask = vi.fn(async () => [])
    const rows = [row('n1', 'u-me', 'Sam Field')]
    expect(await nameBareThreadWriters(rows, ask)).toEqual(rows)
    expect(ask).not.toHaveBeenCalled()
  })

  it('leaves the rows as they were read when the names function fails', async () => {
    const ask = vi.fn(async () => {
      throw new Error('lost signal')
    })
    const rows = [row('n1', 'u-office', null)]
    expect(await nameBareThreadWriters(rows, ask)).toEqual(rows)
  })

  it('turns the job window’s Last note from Someone to the writer', async () => {
    const now = '2026-12-11T20:00:00.000Z'
    const words = (rows: JobThreadNoteRow[]) => lastNoteWords(rows.map((r) => ({ kind: 'note' as const, body: r.body, author: r.author?.name ?? null, at: r.created_at })), now)
    const read = [row('n1', 'u-office', null)]
    expect(words(read)?.sub.startsWith('Someone, ')).toBe(true)
    const named = await nameBareThreadWriters(read, async () => [{ id: 'u-office', name: 'Rosa Office' }])
    expect(words(named)?.sub.startsWith('Rosa Office, ')).toBe(true)
  })
})
