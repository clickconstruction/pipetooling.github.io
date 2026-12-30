import { describe, expect, it, vi } from 'vitest'
import type { MatterArgs, MatterContext } from '../../../supabase/functions/_shared/matterContext'
import { isMatterTool, matterLog, matterTools, runMatterTool } from '../../../supabase/functions/_shared/matterTools'

const line = 'quo:PN123'
const ref = { source: line, source_id: 'proof', job_id: 'one', reason: 'Reviewed job name and date' }
const args = { matter_id: 'matter', refs: [ref] }
function fixture() {
  const row = { id: 'row', at: '2026-01-01T00:00:00Z', jobs_ledger_id: 'one', quo_id: 'proof', channel: 'text',
    mailbox: 'team', channel_id: 'channel', contact_id: 'contact', direction: 'in', body: 'Synthetic text' }
  const files: MatterArgs[] = []
  const sources = [line, 'messages']
  const calls: string[] = []
  const ctx: MatterContext = {
    userId: 'user', invoke: async () => { throw new Error('No tag calls allowed') },
    reader: { rpc: async () => { throw new Error('Unexpected RPC') }, rows: async table => {
      if (table === 'messages') return [row]
      if (table === 'app_settings') return [{ value_text: JSON.stringify({ team: { numberId: 'PN123', phone: '512-555-0184' } }) }]
      if (table === 'contact_channels') return [{ value: '512-555-0120' }]
      if (table === 'message_attachments') return files
      throw new Error('Unexpected table')
    } },
    archive: async (action, input) => {
      calls.push(action)
      return action === 'archive_sources' ? { job_ids: ['one'], sources } : input
    },
  }
  const media = vi.fn(async () => new Uint8Array([97,98,99]))
  const run = (name: string, input: MatterArgs = args) => runMatterTool(name, input, ctx, ctx.archive, { media, token: async () => { throw new Error('No mail') } })
  return { sources, calls, row, files, run, media }
}
describe('restricted dispatcher', () => {
  it('does not put any private payload in the general audit log or allow an unregistered name', () => {
    const names = matterTools.map(t => t.name)
    expect(new Set(names).size).toBe(43)
    for (const name of names) {
      expect(matterLog(name, args)).toBe(true)
      expect(matterLog('view_as', { verb: name })).toBe(true)
      if (name.startsWith('apply_')) expect(isMatterTool(name.replace('apply_', 'plan_'))).toBe(true)
    }
    expect(isMatterTool('toString')).toBe(false)
  })
  it('offers the six desk handoffs without touching records, and never executes write input', async () => {
    const {run, calls} = fixture()
    expect(await run('get_legal_desk_workflows', {})).toMatchObject({
      read_only: true, workflows: ['paper','packet','requests','records','resolution','directory'].map(workflow => ({ workflow })),
    })
    await expect(run('get_legal_desk_workflows', { workflow: 'packet', apply: true })).rejects.toThrow()
    expect(calls).toEqual([])
  })
  it('reopens the correct stored text and media on both calls with the same source id', async () => {
    const { files, run, media, calls } = fixture()
    files.push({ id: 'part', name: 'copy.txt', bucket_path: 'row/part', mime: 'text/plain' })
    const plan = await run('plan_matter_text')
    expect(plan).toMatchObject({ items: [{ channel: 'mms', source: line, source_id: 'proof', sender: '512-555-0120',
      recipients: ['512-555-0184'], files: [{ part_id: 'part', content_base64: 'YWJj' }] }] })
    await run('apply_matter_text', { ...args, plan_hash: 'snapshot' })
    expect(calls).toEqual(['archive_sources','plan_matter_import','archive_sources','apply_matter_import'])
    expect(media).toHaveBeenCalledTimes(2)
  })
  it('denies an ungranted or mismatched source, different job, wrong channel and missing plan', async () => {
    const { run, row, sources, calls } = fixture()
    await expect(run('apply_matter_text')).rejects.toThrow()
    await expect(run('plan_matter_email')).rejects.toThrow()
    await expect(run('plan_matter_text', { ...args, refs: [{ ...ref, source: 'messages' }] })).rejects.toThrow()
    row.jobs_ledger_id = 'sibling'
    await expect(run('plan_matter_text')).rejects.toThrow()
    row.jobs_ledger_id = 'one'
    row.mailbox = 'bids'
    await expect(run('plan_matter_text')).rejects.toThrow()
    sources.shift()
    await expect(run('plan_matter_text')).rejects.toThrow()
    expect(calls.every(c => c === 'archive_sources')).toBe(true)
  })
})
