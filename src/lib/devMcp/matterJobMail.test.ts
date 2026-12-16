import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jobMailImport } from '../../../supabase/functions/_shared/matterJobMail'
import type { MatterArgs, MatterContext } from '../../../supabase/functions/_shared/matterContext'
import { mailTagArgs, tagApplyReply, tagCommitment, tagPlanReply } from '../../../supabase/functions/_shared/devMcpMailTag'
import type { MyMailTagPlanOk } from '../../../supabase/functions/_shared/gcKernels/lib/myMail/contract'

const job_id = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'
const account = 'box@example.test'
const sibling = 'second@example.test'
const thread = (thread_id: string, box = account) => ({ account: box, thread_id })
const input = { destination: 'job_visible', job_id, threads: [thread('base')] }
const plan = (ctx: MatterContext, args: MatterArgs = input) =>
  jobMailImport('plan_job_mail_import', args, ctx) as Promise<{ plan_hash: string; rows: MatterArgs[] }>
const apply = (ctx: MatterContext, plan_hash: string, args: MatterArgs = input) =>
  jobMailImport('apply_job_mail_import', { ...args, plan_hash }, ctx)

function fixture() {
  const saved = new Set<string>()
  const denied = new Set<string>()
  const writes: string[] = []
  const archive = vi.fn(async () => { throw new Error('Unexpected archive access') })
  const options = { subject: 'Synthetic job', drift: false }
  const invoke = vi.fn(async (verb: string, args: MatterArgs) => {
    const parsed = mailTagArgs(args, [account, sibling].map(email => ({ email, name: null, archived: false })))
    if (!parsed.ok || !parsed.value.job) throw new Error('Bad tag')
    const { account: box, threadId, job, forRecord } = parsed.value
    const id = box.email + '/' + threadId
    if (denied.has(threadId)) throw new Error('Sensitive failure detail')
    const done = saved.has(id)
    const chip = { ...job, key: 'pipeline:' + job.id, name: 'Test job', num: 'ZZ-01' }
    const header = { gmailId: threadId, at: null, from: 'sender@example.test', subject: options.subject }
    const tied = !done && threadId === 'tie1'
    const skip = threadId === 'skip'
    const lines = done || tied || skip ? 0 : 1
    const preview: MyMailTagPlanOk = {
      ok: true, plan: true, threadId, account: box.email, job: chip,
      counts: { lines, tied: Number(tied), files: lines, skipped: Number(skip), filed: forRecord ? lines : 0 },
      mails: [done ? { ...header, kind: 'tie', tie: false, why: 'already on this job' }
        : tied ? { ...header, kind: 'tie', tie: true, why: 'a line on the person is tied to this job' }
        : skip ? { ...header, kind: 'skip', why: 'a draft' }
        : { ...header, kind: 'write', files: 1, lands: forRecord ? 'record' : 'followUp' }],
      movingFrom: threadId === 'move' ? 'pipeline:' + other : null,
    }
    const commitment = tagCommitment(parsed.value, preview)
    const hash = (options.drift && threadId === 'late' ? 'b' : 'a').repeat(64)
    if (verb === 'plan_mail_tag') {
      const result = tagPlanReply(commitment, preview, hash)
      if (threadId === 'fake') result.job = { ...chip, id: other }
      return result
    }
    if (verb !== 'apply_mail_tag' || args.plan_hash !== hash) throw new Error('Wrong action or hash')
    writes.push(id)
    if (threadId === 'fail') throw new Error('Sensitive failure detail')
    if (threadId !== 'lost') saved.add(id)
    return tagApplyReply(commitment, preview, {
      ok: true, jobKey: chip.key, lines, tied: Number(tied), files: lines, contactId: null, unknownSender: null,
    })
  })
  const ctx: MatterContext = { userId: 'actor-a', invoke, archive, reader: { rows: vi.fn(), rpc: vi.fn() } }
  return { ctx, invoke, archive, writes, denied, options }
}

beforeEach(() => {
  vi.stubGlobal('Deno', { env: { get: (name: string) => name === 'JOB_MAIL_PLAN_KEY' ? 'synthetic-test-key'.repeat(2) : undefined } })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('explicit job-visible sharing', () => {
  it('rejects implicit sharing, extra destinations, forged permissions, malformed selections and anonymous callers before any read', async () => {
    const { ctx, invoke, archive } = fixture()
    for (const patch of [
      { destination: undefined }, { destination: 'private' }, { matter_id: other }, { source_authorized: true },
      { job_id: 'bad' }, { for_record: 'false' }, { threads: [] }, { threads: Array(11).fill(thread('base')) },
      { threads: [{ ...thread('base'), person: { person_id: other } }] }, { threads: [thread('??')] },
    ]) await expect(plan(ctx, { ...input, ...patch })).rejects.toThrow()
    await expect(plan({ ...ctx, userId: '' })).rejects.toThrow()
    await expect(jobMailImport('apply_matter_import', input, ctx)).rejects.toThrow()
    vi.stubGlobal('Deno', undefined)
    await expect(plan(ctx)).rejects.toThrow(/signing/)
    expect(invoke).not.toHaveBeenCalled()
    expect(archive).not.toHaveBeenCalled()
  })

  it('warns about notifications and visibility, coalesces only identical mailbox threads and verifies each saved result', async () => {
    const { ctx, invoke, archive, writes } = fixture()
    const args = { ...input, threads: [thread('base'), thread('base', account.toUpperCase()), thread('base', sibling), thread('tie1')] }
    const p = await plan(ctx, args)
    expect(p).toMatchObject({
      audience: expect.stringContaining('quoted'), effects: expect.arrayContaining([expect.stringContaining('in-app notice'), expect.stringContaining('Future replies')]),
      counts: { raw: 4, grouped: 3, duplicates: 1, ready: 3, imported: 0 },
    })
    expect(JSON.stringify(p)).not.toContain('a'.repeat(64))
    expect(invoke).toHaveBeenCalledTimes(3)
    expect(invoke).toHaveBeenCalledWith('plan_mail_tag', { tag: { ...thread('base'), job: { jobs_ledger_id: job_id }, for_record: true } })
    expect(writes).toEqual([])
    expect(await apply(ctx, p.plan_hash, args)).toMatchObject({ counts: { imported: 3, remaining: 0, failed: 0, skipped: 1 } })
    expect(writes).toEqual([account + '/base', sibling + '/base', account + '/tie1'])
    await expect(apply(ctx, p.plan_hash, args)).rejects.toThrow(/stale/)
    const again = await plan(ctx, args)
    expect(await apply(ctx, again.plan_hash, args)).toMatchObject({ counts: { imported: 0, skipped: 4 } })
    expect(writes).toHaveLength(3)
    expect(archive).not.toHaveBeenCalled()
    expect(ctx.reader.rows).not.toHaveBeenCalled()
    expect(ctx.reader.rpc).not.toHaveBeenCalled()
  })

  it('authenticates actor, selection, job, filing mode, headers, nested plans and expiry before any write', async () => {
    vi.useFakeTimers()
    const { ctx, writes, options, denied } = fixture()
    const args = { ...input, threads: [thread('base'), thread('late')], for_record: false }
    const { plan_hash } = await plan(ctx, args)
    await expect(apply(ctx, '', args)).rejects.toThrow()
    await expect(apply(ctx, plan_hash.replace(/\..*/, '.' + '0'.repeat(64)), args)).rejects.toThrow(/stale/)
    await expect(apply({ ...ctx, userId: 'actor-b' }, plan_hash, args)).rejects.toThrow(/caller/)
    for (const patch of [{ job_id: other }, { threads: [thread('base')] }, { for_record: true }]) {
      await expect(apply(ctx, plan_hash, { ...args, ...patch })).rejects.toThrow(/stale/)
    }
    options.subject = 'Changed'
    await expect(apply(ctx, plan_hash, args)).rejects.toThrow(/stale/)
    options.subject = 'Synthetic job'
    options.drift = true
    await expect(apply(ctx, plan_hash, args)).rejects.toThrow(/stale/)
    options.drift = false
    denied.add('late')
    await expect(apply(ctx, plan_hash, args)).rejects.toThrow(/stale/)
    denied.clear()
    vi.advanceTimersByTime(16 * 60_000)
    await expect(apply(ctx, plan_hash, args)).rejects.toThrow(/expired/)
    expect(writes).toEqual([])
  })

  it('refuses to issue a token if the outer reply would truncate part of the preview', async () => {
    const { ctx, options, writes } = fixture()
    options.subject = 'x'.repeat(42_000)
    await expect(plan(ctx, { ...input, threads: [thread('base'), thread('late')] })).rejects.toThrow(/fewer threads/)
    expect(writes).toEqual([])
  })

  it('holds moves and skips unchanged mail, reporting refusals, wrong targets and uncertain saves while continuing', async () => {
    const { ctx, writes, denied } = fixture()
    denied.add('deny')
    const args = { ...input, threads: ['deny', 'fake', 'move', 'skip', 'fail', 'lost', 'base'].map(id => thread(id)), for_record: false }
    const p = await plan(ctx, args)
    expect(p.rows.map(r => r.status)).toEqual(['unavailable', 'unavailable', 'held_move', 'unchanged', 'ready', 'ready', 'ready'])
    const result = await apply(ctx, p.plan_hash, args)
    expect(result).toMatchObject({
      counts: { raw: 7, held: 1, skipped: 1, failed: 4, imported: 1, remaining: 5 },
      rows: ['unavailable', 'unavailable', 'held_move', 'unchanged', 'unverified', 'unverified', 'applied'].map(status => ({ status })),
    })
    expect(JSON.stringify(result)).not.toContain('Sensitive failure detail')
    expect(writes).toEqual(['fail', 'lost', 'base'].map(id => account + '/' + id))
  })
})
