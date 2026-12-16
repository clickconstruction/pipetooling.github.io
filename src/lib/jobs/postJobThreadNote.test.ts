import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ inserts: [] as Array<Record<string, unknown>>, error: null as null | { code: string; message: string } }))

vi.mock('../supabase', () => ({
  supabase: {
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        state.inserts.push(row)
        return Promise.resolve({ data: null, error: state.error, status: state.error ? 409 : 201 })
      },
    }),
  },
}))

import { postJobThreadNoteBody } from './postJobThreadNote'

beforeEach(() => {
  state.inserts = []
  state.error = null
})

describe('postJobThreadNoteBody', () => {
  it('writes a plain note with no id of its own', async () => {
    expect(await postJobThreadNoteBody('job-1', 'u1', '  Added 1 photo  ')).toBe(true)
    expect(state.inserts).toEqual([{ job_id: 'job-1', author_user_id: 'u1', body: 'Added 1 photo' }])
  })

  // Punch list #497, PR 2: a marked copy's note is written under the copy's id.
  it('writes a note under the id it is handed', async () => {
    expect(await postJobThreadNoteBody('job-1', 'u1', 'Added a marked photo', 'copy-1')).toBe(true)
    expect(state.inserts).toEqual([{ id: 'copy-1', job_id: 'job-1', author_user_id: 'u1', body: 'Added a marked photo' }])
  })

  it('takes a note that is already there under its id as told, so a replay never doubles it', async () => {
    state.error = { code: '23505', message: 'duplicate key value violates unique constraint' }
    expect(await postJobThreadNoteBody('job-1', 'u1', 'Added a marked photo', 'copy-1')).toBe(true)
  })

  it('answers false for any other refusal, and for a duplicate with no id handed', async () => {
    state.error = { code: '42501', message: 'new row violates row-level security policy' }
    expect(await postJobThreadNoteBody('job-1', 'u1', 'Added a marked photo', 'copy-1')).toBe(false)
    state.error = { code: '23505', message: 'duplicate key value' }
    expect(await postJobThreadNoteBody('job-1', 'u1', 'Added 1 photo')).toBe(false)
  })

  it('writes nothing without a job, an author or words', async () => {
    expect(await postJobThreadNoteBody('', 'u1', 'x')).toBe(false)
    expect(await postJobThreadNoteBody('job-1', '', 'x')).toBe(false)
    expect(await postJobThreadNoteBody('job-1', 'u1', '   ')).toBe(false)
    expect(state.inserts).toEqual([])
  })
})
