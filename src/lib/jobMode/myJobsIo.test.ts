import { describe, expect, it, vi } from 'vitest'
import type { MyJobNote } from './myJobs'

vi.mock('../supabase', () => ({ supabase: { from: () => ({}), rpc: async () => ({ data: [], error: null }) } }))

import { nameBareWriters } from './myJobsIo'

const note = (by: string | null, name: string | null): MyJobNote => ({ jobId: 'job-a', createdAt: '2026-12-09T18:00:00.000Z', body: 'ZZ Test', authorUserId: by, authorName: name })

describe('nameBareWriters (finding 1103)', () => {
  it('asks the names function for the bare writers alone, once, and names their notes', async () => {
    const ask = vi.fn(async (ids: string[]) => ids.map((id) => ({ id, name: id === 'u-office' ? 'Rosa Office' : null })))
    const out = await nameBareWriters([note('u-office', null), note('u-me', 'Sam Field'), note('u-office', null), note('u-dev', null)], ask)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(ask).toHaveBeenCalledWith(['u-office', 'u-dev'])
    expect(out.map((n) => n.authorName)).toEqual(['Rosa Office', 'Sam Field', 'Rosa Office', null])
  })

  it('makes no second read when every writer is named', async () => {
    const ask = vi.fn(async () => [])
    const notes = [note('u-me', 'Sam Field')]
    expect(await nameBareWriters(notes, ask)).toEqual(notes)
    expect(ask).not.toHaveBeenCalled()
  })

  it('leaves the notes as they were read when the names function fails', async () => {
    const ask = vi.fn(async () => { throw new Error('lost signal') })
    const notes = [note('u-office', null)]
    expect(await nameBareWriters(notes, ask)).toEqual(notes)
  })
})
