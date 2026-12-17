import { describe, expect, it, vi } from 'vitest'
import { setPersonDocumentArchived } from './personDocumentsIo'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../supabase', () => ({ supabase: { rpc } }))

const request = { personId: 'person', docId: 'doc', archive: true, expectUpdatedAt: '2026-12-01T12:00:00.000001Z' }
const result = { ok: true, person_id: 'person', document: { id: 'doc' }, updated_at: '2026-12-02T12:00:00Z' }

describe('named document archive writes', () => {
  it.each([true, false])('sends only the exact version and archive flag %s for the named row', async archive => {
    rpc.mockResolvedValueOnce({ data: result, error: null })
    expect(await setPersonDocumentArchived({ ...request, archive })).toEqual({ ok: true })
    expect(rpc).toHaveBeenLastCalledWith('dev_person_doc_write', {
      p: { person_id: 'person', doc_id: 'doc', expect_updated_at: request.expectUpdatedAt, archive },
      p_dry_run: false,
    })
  })

  it('requires a version and never replays an ambiguous write', async () => {
    rpc.mockClear()
    expect((await setPersonDocumentArchived({ ...request, expectUpdatedAt: '' })).ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    expect(await setPersonDocumentArchived(request)).toEqual({ ok: false, why: expect.stringContaining('Connection lost before confirmation') })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it.each([null, { ...result, ok: false }, { ...result, person_id: 'other' }, { ...result, document: { id: 'other' } }])('rejects a missing or mismatched reply %o', async data => {
    rpc.mockResolvedValueOnce({ data, error: null })
    expect((await setPersonDocumentArchived(request)).ok).toBe(false)
  })
})
