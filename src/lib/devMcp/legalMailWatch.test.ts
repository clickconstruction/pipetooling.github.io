import { describe, it, expect, vi } from 'vitest'
import { scanPage, matchReason, type Watch, mailPorts } from '../../../supabase/functions/_shared/legalMailWatch'
import { runMatterTool, matterTools } from '../../../supabase/functions/_shared/matterTools'
import type { MatterContext } from '../../../supabase/functions/_shared/matterContext'

const watch: Watch = {
  job_id: 'j',
  source: 'gmail:user@example.invalid',
  since: '2026-01-01',
  checkpoint: {},
  title: 'Orchid house',
  numbers: ['521'],
  address: '109 Example Way',
}
const header = (id: string) => ({
  id,
  threadId: 'aa',
  internalDate: '1786824090000',
  labelIds: id === 'd' ? ['DRAFT'] : [],
  payload: {
    headers: [
      { name: 'From', value: 'Supplier <supplier@example.invalid>' },
      { name: 'Subject', value: id === 'a' ? 'Job 521 Orchid house' : 'Orchid house' },
    ],
  },
})
function fixture() {
  return {
    find: vi.fn(async () => ({ messages: ['a', 'b', 'c', 'd'].map((id) => ({ id })), nextPageToken: 'page' })),
    header: vi.fn(async (id: string) => header(id)),
    thread: vi.fn(async () => ({ messages: ['a', 'b', 'c', 'd', 'e'].map(header) })),
    known: vi.fn(async () => ['c']),
    capture: vi.fn(async (id: string) => ({ id })),
  }
}
describe('private mailbox scan', () => {
  it('records a failure for an explicitly requested draft instead of looping', async () => {
    const p = fixture()
    expect((await scanPage({ ...watch, requested: 'd' }, p)).rows).toMatchObject([{ ref: 'd', failed: true }])
    expect(p.capture).not.toHaveBeenCalled()
  })
  it('uses both signals, preserves the cursor, avoids known copies and holds weak matches', async () => {
    const p = fixture()
    const r = await scanPage(watch, p)
    expect(r.rows).toMatchObject([
      { ref: 'a', record: { id: 'a' } },
      { ref: 'b', reason: 'Possible match' },
    ])
    expect(p.header).toHaveBeenCalledTimes(3)
    expect(p.capture).toHaveBeenCalledTimes(1)
    expect(r.checkpoint.page).toBe('page')
    await scanPage({ ...watch, checkpoint: r.checkpoint }, p, Date.now() + 60000)
    expect(p.find).toHaveBeenLastCalledWith(expect.stringContaining('in:anywhere -in:drafts'), 'page')
    expect(matchReason(watch, 'job 5211', 'Orchid house')).toBe('Possible match')
    expect(matchReason(watch, 'JP521', '109 Example Way')).toBe('Job number and site')
  })
  it('follows long linked threads and queues missing originals independently', async () => {
    const p = fixture()
    p.capture.mockRejectedValueOnce(new Error('held'))
    const r = await scanPage({ ...watch, linked: 'aa' }, p)
    expect(r.rows).toMatchObject([{ failed: true }, { ref: 'b', record: { id: 'b' } }])
    expect(r.checkpoint.index).toBe(4)
    const t = await scanPage({ ...watch, linked: 'aa', checkpoint: r.checkpoint }, p)
    expect(t.rows).toMatchObject([{ ref: 'e', record: { id: 'e' } }])
    expect(t.checkpoint.tag).toBe('aa')
    expect(p.find).not.toHaveBeenCalled()
  })
  it('does not fall through to a mailbox search for a selected match or swallow provider errors', async () => {
    const p = fixture()
    expect((await scanPage({ ...watch, requested: 'b' }, p)).rows).toMatchObject([{ reason: 'Reviewed selection' }])
    expect(p.find).not.toHaveBeenCalled()
    p.find.mockRejectedValueOnce(new Error('provider down'))
    await expect(scanPage(watch, p)).rejects.toThrow('provider down')
  })
  it('uses read-only Gmail calls, includes trash and saves MIME with attachment bytes', async () => {
    const urls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        urls.push(url)
        expect(init.method ?? 'GET').toBe('GET')
        const message = {
          ...header('a'),
          payload: {
            ...header('a').payload,
            mimeType: 'multipart/mixed',
            parts: [{ partId: '1', mimeType: 'application/pdf', filename: 'a.pdf', body: { attachmentId: 'ab' } }],
          },
        }
        const data = url.includes('attachments/')
          ? { data: 'YWJj' }
          : url.includes('format=raw')
            ? { id: 'a', raw: 'YWJj' }
            : url.includes('/messages?')
              ? { messages: [{ id: 'a' }] }
              : message
        return new Response(JSON.stringify(data), { status: 200 })
      }),
    )
    try {
      const r = await scanPage(
        watch,
        mailPorts('sample', watch, async () => []),
      )
      expect(urls[0]).toContain('includeSpamTrash=true')
      expect(r.rows[0]).toMatchObject({
        record: { source: watch.source, original_base64: 'YWJj', files: [{ content_base64: 'YWJj' }] },
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('routes all desk operations only through the restricted RPC and requires preview hashes', async () => {
    const desk = vi.fn(async () => ({}))
    const ctx = { desk } as unknown as MatterContext
    const run = (verb: string, args: Record<string, unknown>) =>
      runMatterTool(verb, args, ctx, ctx.archive, { token: vi.fn(), media: vi.fn() })
    for (const tool of matterTools.slice(-14)) {
      if (tool.name.startsWith('apply_')) await expect(run(tool.name, {})).rejects.toThrow('plan hash')
      await run(tool.name, { plan_hash: 'test' })
      expect(desk).toHaveBeenLastCalledWith(tool.name, { plan_hash: 'test' })
    }
    expect(desk).toHaveBeenCalledTimes(14)
  })
})
