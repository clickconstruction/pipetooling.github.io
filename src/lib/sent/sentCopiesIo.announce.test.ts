// @vitest-environment jsdom
/**
 * `fileSentCopy` announces a row it wrote, and says nothing of one it could not write (finding 1020).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ errors: [] as Array<{ code: string } | null>, inserts: [] as Array<Record<string, unknown>> }))
vi.mock('../supabase', () => ({
  supabase: {
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        h.inserts.push(row)
        return Promise.resolve({ error: h.errors.shift() ?? null })
      },
    }),
  },
}))

import { fileSentCopy } from './sentCopiesIo'
import { onSentCopyFiled } from './sentCopyEvents'

const JOB = '11111111-1111-4111-8111-111111111111'
const filing = { kind: 'lien_affidavit_copy', title: 'Copy of lien affidavit', how: 'print' as const, jobIds: [JOB, null], sourceSnapshot: { a: 1 } }

describe('a filed copy is announced once its row is written', () => {
  const heard = vi.fn()
  beforeEach(() => {
    h.errors = []
    h.inserts = []
    heard.mockClear()
  })

  it('names the jobs the row is about', async () => {
    const stop = onSentCopyFiled(heard)
    expect(await fileSentCopy(filing, null)).toBe(true)
    expect(heard.mock.calls).toEqual([[[JOB]]])
    stop()
  })

  it('announces a row that went in on the second try, without the column an older database lacks', async () => {
    h.errors = [{ code: 'PGRST204' }, null]
    const stop = onSentCopyFiled(heard)
    expect(await fileSentCopy(filing, null)).toBe(true)
    expect(h.inserts).toHaveLength(2)
    expect('source_snapshot' in h.inserts[1]!).toBe(false)
    expect(heard).toHaveBeenCalledTimes(1)
    stop()
  })

  it('says nothing of a row that was refused, or of a filing that names no kind the table takes', async () => {
    h.errors = [{ code: '42501' }]
    const stop = onSentCopyFiled(heard)
    expect(await fileSentCopy(filing, null)).toBe(false)
    expect(await fileSentCopy({ ...filing, kind: 'Not A Kind' }, null)).toBe(false)
    expect(heard).not.toHaveBeenCalled()
    stop()
  })
})
