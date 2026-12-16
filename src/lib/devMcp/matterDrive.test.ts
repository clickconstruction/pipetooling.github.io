import { describe, expect, it, vi } from 'vitest'
import type { MatterArgs, MatterContext } from '../../../supabase/functions/_shared/matterContext'
import { driveMatter, withMatterDrive } from '../../../supabase/functions/_shared/matterDrive'

const scope = { matter_id: '10000000-0000-4000-8000-000000000001', job_id: '20000000-0000-4000-8000-000000000002' }
const rowId = '30000000-0000-4000-8000-000000000003'
const file_id = 'zz_example_drive_file_1'
const modified_time = '2026-11-02T12:00:00Z'
const sha256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' // abc
const selected = { ...scope, file_id, modified_time, sha256 }
const facts = { id: file_id, name: 'Example.txt', kind: 'file', mime: 'text/plain', size_bytes: 3, modified_time, sha256, trashed: false }
const plan_hash = '1'.repeat(64)
const apply = { ...selected, plan_hash }
const plan = 'plan_drive_evidence'
const save = 'apply_drive_evidence'
const resolve = 'resolve_evidence_links'
const denied = 'zz_outside_job_123456789'
const shortcut = 'zz_shortcut_1234567890'
const folder = 'zz_nested_folder_123456'
const receipt = { audience: 'matter_owner_only', released_to_firm: false, job_visible: false, source_writes: false, notifications: false }
const grants = { matter_id: scope.matter_id, job_ids: [scope.job_id], sources: ['drive'] }
const media = (s: string) => new Response(s, { headers: { 'Content-Type': 'application/octet-stream' } })

function fixture() {
  let stored: MatterArgs | undefined
  const archive = vi.fn(async (action: string, input: MatterArgs): Promise<MatterArgs> => {
    if (action === 'archive_sources') return grants
    if (action === 'plan_matter_import') return { ...receipt, applied: false, plan_hash, duplicates: stored ? 1 : 0, secret: 'hidden' }
    if (action === 'apply_matter_import') {
      if (input.plan_hash !== plan_hash) return { error: 'hidden' }
      const duplicates = stored ? 1 : 0
      stored ??= { ...(input.items as MatterArgs[])[0], id: rowId }
      return { ...receipt, applied: true, item_ids: [rowId], imported: 1 - duplicates, duplicates }
    }
    if (action === 'get_matter_communications' && stored && input.id === rowId) return { ...grants, items: [stored] }
    throw new Error('unexpected archive action')
  })
  const driveLink = vi.fn(async (action: string, job: string, id: string) => {
    if (id === denied || job !== scope.job_id) return new Response('hidden', { status: 403 })
    return action === 'open' ? Response.json({ url: `https://drive.google.com/file/d/${id}/view` }) : media('abc')
  })
  const invoke = vi.fn(async (verb: string, input: MatterArgs): Promise<MatterArgs> => {
    if (verb !== 'read_drive_folder') throw new Error('unexpected nested write')
    if (input.file === shortcut) return { file: { ...facts, id: shortcut, kind: 'shortcut', points_to: file_id } }
    if (input.file === folder) return { file: { ...facts, id: folder, kind: 'folder' } }
    if (input.folder === folder) return {
      folder: { id: folder, trashed: false }, entries: [facts, { id: denied, name: 'hidden' }], next_page: 'next',
    }
    return { file: { ...facts, owner: 'hidden' }, shared_with: ['hidden'] }
  })
  return {
    userId: 'zz-test', reader: { rows: vi.fn(), rpc: vi.fn() }, invoke, archive, driveLink,
  }
}

describe('Drive review copies', () => {
  it('requires the same caller adapter and an explicit source and job grant before any lookup', async () => {
    const ctx = fixture()
    const bare: MatterContext = { reader: ctx.reader, userId: ctx.userId, archive: ctx.archive, invoke: ctx.invoke }
    expect(await driveMatter(plan, selected, bare)).toEqual({ error: 'drive_access_unavailable' })
    for (const grant of [{ ...grants, sources: [] }, { ...grants, job_ids: [] }, { ...grants, matter_id: rowId }, { error: 'hidden' }]) {
      ctx.archive.mockResolvedValueOnce(grant)
      expect(await driveMatter(save, apply, ctx)).toEqual({ error: 'drive_scope_denied' })
    }
    expect(ctx.driveLink).not.toHaveBeenCalled()
    expect(ctx.invoke).not.toHaveBeenCalled()
  })

  it('posts only the caller-authorized job and file to drive-link', async () => {
    const send = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 403 }))
    vi.stubGlobal('fetch', send)
    try {
      const ctx = withMatterDrive(fixture(), 'https://example.invalid', 'anon', 'caller')
      expect(await driveMatter(plan, selected, ctx)).toEqual({ error: 'inaccessible_or_unavailable' })
      expect(send).toHaveBeenCalledWith('https://example.invalid/functions/v1/drive-link', expect.objectContaining({
        redirect: 'error', headers: expect.objectContaining({ Authorization: 'Bearer caller' }),
        body: JSON.stringify({ action: 'open', job: { jobs_ledger_id: scope.job_id }, driveFileId: file_id }),
      }))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('resolves shortcut targets independently, strips unrelated facts and never follows arbitrary URLs', async () => {
    const ctx = fixture()
    const links = [`https://drive.google.com/file/d/${shortcut}/view`, denied, `https://example.invalid/?id=${file_id}`]
    const result = await driveMatter(resolve, { ...scope, links }, ctx)
    expect(result).toMatchObject({ results: [
      { file_id, sha256, modified_time, shortcut_hops: 1 },
      { index: 1, gap: 'inaccessible_or_unavailable' }, { index: 2, gap: 'invalid_drive_link' },
    ] })
    expect(JSON.stringify(result)).not.toContain('hidden')
    expect(ctx.invoke.mock.calls.map(c => c[1])).toEqual([{ file: shortcut }, { file: file_id }])
    expect(ctx.driveLink.mock.calls.every(c => c[0] === 'open')).toBe(true)
  })

  it('stops cycles and does not reveal an out-of-scope shortcut target', async () => {
    const ctx = fixture()
    for (const [points_to, gap] of [[shortcut, 'shortcut_cycle_or_limit'], [denied, 'inaccessible_or_unavailable']]) {
      ctx.invoke.mockResolvedValueOnce({ file: { ...facts, id: shortcut, kind: 'shortcut', points_to } })
      expect(await driveMatter(resolve, { ...scope, links: [shortcut] }, ctx)).toMatchObject({ results: [{ index: 0, gap }] })
    }
    expect(ctx.invoke).toHaveBeenCalledTimes(2)
  })

  it('lists only on request, with pagination and a gap for denied children', async () => {
    const ctx = fixture()
    const args = { ...scope, links: [folder] }
    expect(await driveMatter(resolve, args, ctx)).toMatchObject({ results: [{ gap: 'folder_not_listed' }] })
    const result = await driveMatter(resolve, { ...args, list_folder: true, page: 'start' }, ctx)
    expect(result).toMatchObject({ results: [{ entries: [{ file_id }, { gap: 'child_inaccessible' }], next: { page: 'next', offset: 0 } }] })
    expect(JSON.stringify(result)).not.toContain(denied)
    expect(ctx.invoke).toHaveBeenLastCalledWith('read_drive_folder', { folder, page: 'start' })
    expect(ctx.driveLink.mock.calls.every(c => c[0] === 'open')).toBe(true)
  })

  it('holds unsupported versions and never accepts submitted bytes, folder or shortcut as a copy', async () => {
    const ctx = fixture()
    for (const bad of [{ ...selected, files: [selected] }, { ...selected, content_base64: 'YWJj' }, { ...selected, file_id: shortcut },
      { ...selected, file_id: folder }, { ...selected, sha256: '0'.repeat(64) }]) {
      expect(await driveMatter(plan, bad, ctx)).toHaveProperty('error')
    }
    for (const changed of [{ sha256: null }, { size_bytes: 2 ** 24 }, { modified_time: null }, { trashed: true }, { id: denied }]) {
      ctx.invoke.mockResolvedValueOnce({ file: { ...facts, ...changed } })
      expect(await driveMatter(save, apply, ctx)).toHaveProperty('error')
    }
    expect(ctx.driveLink.mock.calls.every(c => c[0] === 'open')).toBe(true)
    expect(ctx.archive.mock.calls.every(c => c[0] === 'archive_sources')).toBe(true)
  })

  it('rejects changed, short and oversized streams and a metadata race before writing', async () => {
    const ctx = fixture()
    for (const payload of ['abd', 'ab', 'abcd']) {
      ctx.driveLink.mockResolvedValueOnce(Response.json({ url: `https://drive.google.com/file/d/${file_id}/view` })).mockResolvedValueOnce(media(payload))
      expect(await driveMatter(save, apply, ctx)).toHaveProperty('error')
    }
    ctx.invoke.mockResolvedValueOnce({ file: facts }).mockResolvedValueOnce({ file: { ...facts, name: 'Renamed' } })
    expect(await driveMatter(save, apply, ctx)).toEqual({ error: 'version_changed' })
    expect(ctx.archive.mock.calls.every(c => c[0] === 'archive_sources')).toBe(true)
  })

  it('rechecks the source after download and passes the authenticated hash to the RPC', async () => {
    const ctx = fixture()
    ctx.archive.mockResolvedValueOnce(grants).mockResolvedValueOnce({ ...grants, sources: [] })
    expect(await driveMatter(save, apply, ctx)).toEqual({ error: 'drive_scope_denied' })
    expect(await driveMatter(save, selected, ctx)).toEqual({ error: 'plan_hash_required' })
    expect(await driveMatter(save, { ...apply, plan_hash: '2'.repeat(64) }, ctx)).toEqual({ error: 'archive_refused' })
  })

  it('withholds the plan if the archive cannot confirm a private audience', async () => {
    const ctx = fixture()
    ctx.archive.mockResolvedValueOnce(grants).mockResolvedValueOnce(grants)
      .mockResolvedValueOnce({ ...receipt, applied: false, plan_hash, job_visible: true })
    expect(await driveMatter(plan, selected, ctx)).toEqual({ error: 'archive_plan_unavailable' })
  })

  it('withholds all resolved names when a source grant expires during discovery', async () => {
    const ctx = fixture()
    ctx.archive.mockResolvedValueOnce(grants).mockResolvedValueOnce({ ...grants, sources: [] })
    expect(await driveMatter(resolve, { ...scope, links: [file_id] }, ctx)).toEqual({ error: 'drive_scope_denied' })
  })

  it('rechecks live job access on apply and refuses a denied stream', async () => {
    const ctx = fixture()
    expect(await driveMatter(plan, selected, ctx)).toMatchObject({ plan_hash })
    ctx.driveLink.mockResolvedValueOnce(Response.json({ url: `https://drive.google.com/file/d/${file_id}/view` }))
      .mockResolvedValueOnce(new Response('hidden', { status: 403 }))
    expect(await driveMatter(save, apply, ctx)).toEqual({ error: 'download_denied' })
    expect(ctx.archive.mock.calls.some(c => c[0] === 'apply_matter_import')).toBe(false)
  })

  it('rebuilds one private item, verifies stored bytes and relies on archive deduplication', async () => {
    const ctx = fixture()
    const preview = await driveMatter(plan, selected, ctx)
    expect(preview).toMatchObject({ plan_hash, file: { sha256 }, duplicates: 0, evidence_promotion: false, firm_release: false })
    expect(JSON.stringify(preview)).not.toMatch(/hidden|YWJj/)
    expect(await driveMatter(save, apply, ctx)).toMatchObject({ verified: true, id: rowId, imported: 1, gaps: [] })
    const payload = ctx.archive.mock.calls.find(c => c[0] === 'plan_matter_import')![1]
    expect(payload.items).toMatchObject([{ source: 'drive', files: [{ part_id: file_id, content_base64: 'YWJj', sha256 }] }])
    expect(ctx.archive).toHaveBeenCalledWith('apply_matter_import', { ...payload, plan_hash })
    expect(ctx.driveLink.mock.calls.filter(c => c[0] === 'read')).toHaveLength(2)
    expect(await driveMatter(plan, selected, ctx)).toMatchObject({ duplicates: 1 })
    expect(await driveMatter(save, apply, ctx)).toMatchObject({ verified: true, imported: 0, duplicates: 1 })
  })

  it('reports a committed but corrupted copy without retrying the write', async () => {
    const ctx = fixture()
    const original = ctx.archive.getMockImplementation()!
    ctx.archive.mockImplementation(async (action, input) => {
      const result = await original(action, input)
      if (action === 'get_matter_communications') {
        const item = (result.items as { files: MatterArgs[] }[])[0]!
        item.files[0]!.content_base64 = 'YWJk'
      }
      return result
    })
    expect(await driveMatter(save, apply, ctx)).toMatchObject({ verified: false, imported: 1, gaps: ['stored_copy_unverified'] })
    expect(ctx.archive.mock.calls.filter(c => c[0] === 'apply_matter_import')).toHaveLength(1)
  })
})
