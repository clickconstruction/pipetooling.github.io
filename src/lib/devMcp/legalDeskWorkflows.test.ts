import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { legalDeskWorkflows } from '../../../supabase/functions/_shared/legalDeskWorkflows'
import { matterTools } from '../../../supabase/functions/_shared/matterTools'
import { legalDeskFromSearch } from '../legal/legalDeskRoute'

describe('Legal Desk handoffs', () => {
  it('checks a job and sends only the verified payer to the correct tab', async () => {
    const rpc = vi.fn(async () => ({ job_id: 'job', matter_id: 'matter', payer_key: 'c:a&b', stage: 'review', jobs: ['private'] }))
    const result = await legalDeskWorkflows({ workflow: 'requests', job_id: 'job', matter_id: 'matter' }, rpc)
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('resolve_project_scope', { job_id: 'job', matter_id: 'matter' })
    expect(result.context).not.toHaveProperty('jobs')
    expect(result.workflows).toHaveLength(1)
    expect(legalDeskFromSearch(new URL(result.workflows[0]!.href, 'https://example.org').searchParams)).toMatchObject({ account:'c:a&b', tab:'fees_steps' })
    await expect(legalDeskWorkflows({ job_id:'other' }, rpc)).rejects.toThrow('verify')
    await expect(legalDeskWorkflows({ job_id:'job', matter_id:'other' }, rpc)).rejects.toThrow('verify')
    await expect(legalDeskWorkflows({ matter_id:'matter' }, rpc)).rejects.toThrow()
    await expect(legalDeskWorkflows({ workflow:'send' }, rpc)).rejects.toThrow()
  })
  it('names only registered commands, each planned write with its exact apply partner', async () => {
    const server = readFileSync('supabase/functions/dev-mcp/index.ts','utf8')
    const names = new Set([...matterTools.map(t => t.name), ...Array.from(server.matchAll(/name: '([a-z_]+)'/g), m => m[1])])
    const result = await legalDeskWorkflows({}, async () => { throw new Error('Unexpected read') })
    for (const row of result.workflows) {
      for (const name of [...row.reads,...row.plans,...row.apply_after_review]) expect(names.has(name), name).toBe(true)
      expect(row.href).toBe('/legal-desk')
    }
  })
})
