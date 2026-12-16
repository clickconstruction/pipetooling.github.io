import { describe, expect, it } from 'vitest'
import { discoverMatter } from '../../../supabase/functions/_shared/matterDiscovery'
import type { MatterContext, MatterArgs as Row } from '../../../supabase/functions/_shared/matterContext'
import type { RowsQuery } from '../../../supabase/functions/_shared/devMcpComposites'
import { buildRowsQuery } from '../../../supabase/functions/_shared/devMcpDoor'

const args = { matter_id: 'case', job_id: 'standalone' }
const job = { id: args.job_id, job_name: 'Synthetic Orchid Hall', click_number: 'ZZ-0421', bid_id: 'bid-one' }
const first = 'one@example.invalid'
const second = 'two@example.invalid'
const gmail = 'gmail:' + first
const source = 'quo:PN123'
const date = '2024-06-01T13:00:00.000Z'
const day = Date.parse(date)
const stored = (id: string, extra: Row = {}) => ({
  id, jobs_ledger_id: job.id, channel: 'text', at: date, created_at: date, contact_id: 'peer',
  direction: 'in', body: 'Orchid', mailbox: 'team', quo_id: null, contact_channels: { value: '512-555-0102' },
  message_attachments: [], ...extra,
})
type Reply = {
  items: Array<{ source: string; source_id: string; thread_id: string; channel: string; body: string; sender: string;
    recipients: string[]; fidelity: string; files: Row[]; metadata: Row }>
  groups: Array<{ group_id: string; variants: Row[] }>
  conversations: Array<{ thread_id: string; item_indexes: number[] }>
  coverage: { raw: number; grouped: number; skipped: number; failed: number; capped: number; reports: Row[]; gaps: string[]; since: string }
  next_cursor: string | null
}
function run(ctx: MatterContext, input: Row = {}, name = 'search_project_mail') {
  return discoverMatter(name, { ...args, ...input }, ctx) as Promise<Reply>
}
function accepts(row: Row, query: RowsQuery) {
  return query.filters?.every(({ column, op, value }) => {
    const v = row[column]
    if (op === 'eq' || op === 'is') return v === value
    if (op === 'in') return Array.isArray(value) && value.includes(v)
    if (op === 'gt') return String(v) > String(value)
    if (op === 'gte') return String(v) >= String(value)
    if (op === 'lt') return String(v) < String(value)
    if (op === 'lte') return String(v) <= String(value)
    throw Error('Unexpected filter')
  })
}
function fixture(sources: string[], messages: Row[] = [], total = 1) {
  const calls: string[] = []
  const invoke: MatterContext['invoke'] = async (verb, input) => {
    calls.push(verb)
    if (verb === 'search_mail') {
      const account = (input.accounts as string[])[0]!
      const before = Number(/before:(\d+)/.exec(String(input.q))?.[1])
      const hits = Array.from({ length: total }, (_, i) => ({
        id: 'abcd' + i, account, thread_id: 'thread-' + (i % 2), date: new Date(day - Math.floor(i / 3) * 1000).toISOString(),
      })).filter(h => Date.parse(h.date) < before * 1000)
      const page = hits.slice(0, Number(input.max))
      return { accounts: [{ account, hits: page.length, more: hits.length > page.length }], hits: page, refused: [] }
    }
    if (verb === 'read_mail') return { account: input.account, id: input.id, from: 'sender@example.invalid',
      to: [first], cc: [second], subject: 'Fwd: Orchid', labels: ['SENT'], text: 'quoted history', date,
      rfc_message_id: '<' + input.id + '@example.invalid>', truncated: true, files: [
        { name: 'spec.pdf', mime: 'application/pdf', size: input.account === first ? 3 : 5 },
      ] }
    if (verb === 'read_mail_file_text') return { ...input, size_bytes: input.account === first ? 3 : 5, text: 'needle', next_offset: null, sha256: 'a'.repeat(64) }
    if (verb === 'read_mail_file') return { ...input, content_base64: 'YWJj', length: 3, size_bytes: 3, next_offset: null,
      sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }
    throw Error('Unexpected verb')
  }
  const ctx: MatterContext = {
    userId: 'reviewer', invoke,
    archive: async (action, input) => {
      calls.push(action)
      expect(action).toBe('archive_sources')
      expect(input).toEqual({ matter_id: 'case' })
      return { sources, job_ids: [job.id, 'change'] }
    },
    reader: {
      rpc: async () => { throw Error('Unexpected RPC') },
      rows: async (table, query) => {
        calls.push(table)
        if (table === 'jobs_ledger') return [job]
        if (table === 'app_settings') return [{ value_text: JSON.stringify({
          team: { numberId: 'PN123', phone: '512-555-0199' }, bids: { numberId: 'PN999' },
        }) }]
        expect(table).toBe('messages')
        expect(buildRowsQuery(query, new Set(['jobs_ledger_id', 'bid_id', 'created_at', 'at', 'id', 'mailbox', 'quo_id', 'channel', 'channel_id', 'project_id', 'estimate_id'])).ok).toBe(true)
        return messages.filter(r => accepts(r, query)).sort((a, b) => String(a.id).localeCompare(String(b.id))).slice(0, query.limit)
      },
    },
  }
  return { ctx, calls }
}

describe('private matter discovery', () => {
  it('denies ungranted sources and unrelated jobs before any data read, including cursor replay', async () => {
    const { ctx, calls } = fixture([gmail], [], 4)
    await expect(run(ctx, { job_id: 'same-payer' })).rejects.toThrow()
    await expect(run(ctx, { accounts: [second] })).rejects.toThrow()
    expect(calls).toEqual(['archive_sources', 'archive_sources'])
    const page = await run(ctx, { limit: 1 })
    await expect(run(ctx, { cursor: page.next_cursor, q: 'changed' })).rejects.toThrow(/cursor/)
    ctx.archive = async () => ({ job_ids: [job.id], sources: [] })
    await expect(run(ctx, { cursor: page.next_cursor })).rejects.toThrow()
  })

  it('drops the entire response on mid-page revocation', async () => {
    const { ctx } = fixture([gmail])
    let checks = 0
    ctx.archive = async () => ({ job_ids: [job.id], sources: ++checks === 1 ? [gmail] : [] })
    await expect(run(ctx)).rejects.toThrow(/access changed/)
  })

  it('keeps forward bodies, recipients, attachment-only matches and conflicting versions together', async () => {
    const { ctx, calls } = fixture([gmail, 'gmail:' + second])
    const result = await run(ctx, { q: 'needle', files: 'text', since: '2024-06-01' })
    expect(result.coverage).toMatchObject({ raw: 2, grouped: 1, originals_opened: 0, since: '2024-06-01T05:00:00.000Z' })
    expect(result.groups[0]?.variants).toHaveLength(2)
    expect(result.items[0]).toMatchObject({ fidelity: 'truncated', body: 'quoted history', recipients: [first, second],
      metadata: { match_reasons: ['job_terms_in_gmail', 'attachment_text'] }, files: [{ text: 'needle', part_id: 'listed-1' }] })
    expect(calls.every(v => ['archive_sources', 'jobs_ledger', 'search_mail', 'read_mail', 'read_mail_file_text'].includes(v))).toBe(true)
    expect((await run(ctx, { files: 'bytes', accounts: [first] })).items[0]?.files[0]?.content_base64).toBe('YWJj')
  })

  it('pages 1,206 copies across two accounts with boundary ties, without skips or duplicate results', async () => {
    const { ctx } = fixture([gmail, 'gmail:' + second], [], 603)
    const copies = new Set<string>()
    const groups = new Set<string>()
    let cursor: string | null = null
    let pages = 0
    do {
      const result: Reply = await run(ctx, { cursor })
      for (const item of result.items) copies.add(item.source + item.source_id)
      for (const group of result.groups) groups.add(group.group_id)
      expect(result.coverage.raw).toBe(result.coverage.grouped * 2)
      cursor = result.next_cursor
      expect(++pages).toBeLessThan(160)
    } while (cursor)
    expect(copies.size).toBe(1206)
    expect(groups.size).toBe(603)
  })

  it('retries only a failed account without echoing provider errors or advancing its cursor', async () => {
    const { ctx } = fixture([gmail, 'gmail:' + second])
    const invoke = ctx.invoke
    ctx.invoke = async (verb, input) => {
      if (verb === 'read_mail' && input.account === first) throw Error('sensitive provider response')
      return invoke(verb, input)
    }
    const page = await run(ctx)
    expect(page.coverage.failed).toBe(1)
    expect(JSON.stringify(page)).not.toContain('sensitive')
    expect(page.items.map(i => i.source)).toEqual(['gmail:' + second])
    ctx.invoke = invoke
    const retry = await run(ctx, { cursor: page.next_cursor })
    expect(retry.items.map(i => i.source)).toEqual([gmail])
    expect(retry.next_cursor).toBeNull()
  })

  it('scopes Messages and Quo by linked job, bid and authorized line only, without duplicate SMS', async () => {
    const { ctx, calls } = fixture(['messages', source], [
      stored('01', { quo_id: 'SM1', direction: 'out', message_attachments: [{ id: 'part-a', name: 'image.jpg', mime: 'image/jpeg' }] }),
      stored('02', { quo_id: 'SM2', mailbox: 'bids' }), stored('03', { jobs_ledger_id: 'change', bid_id: job.bid_id }),
      stored('04', { jobs_ledger_id: 'unrelated', bid_id: job.bid_id }), stored('05', { jobs_ledger_id: null, bid_id: job.bid_id }),
      stored('06'), stored('07', { channel: 'email', rfc_message_id: '<m@example.invalid>' }),
    ])
    const items: Reply['items'] = []
    let cursor: string | null = null
    do {
      const page: Reply = await run(ctx, { cursor, limit: 2 }, 'search_project_texts')
      expect(page.coverage.failed).toBe(0)
      items.push(...page.items)
      cursor = page.next_cursor
    } while (cursor)
    expect(items.map(i => i.source_id).sort()).toEqual(['05', '06', 'SM1'])
    expect(items.find(i => i.source === source)).toMatchObject({ channel: 'mms', sender: '512-555-0199', recipients: ['512-555-0102'],
      files: [{ part_id: 'part-a' }], metadata: { review_required: true, message_id: '01' } })
    const conversations = await run(ctx, { accounts: ['messages'] }, 'find_job_conversations')
    expect(conversations.items.map(i => i.source_id)).toEqual(['06', '07'])
    expect(calls).not.toContain('search_mail')
  })
})

describe('discovery limits', () => {
  it('does not fetch ambiguous duplicate filenames and preserves both listed ordinals', async () => {
    const { ctx, calls } = fixture([gmail])
    const invoke = ctx.invoke
    ctx.invoke = async (verb, input) => {
      const result = await invoke(verb, input) as Row
      if (verb === 'read_mail') result.files = [{ name: 'copy.pdf' }, { name: 'copy.pdf' }]
      return result
    }
    const page = await run(ctx, { files: 'bytes' })
    expect(page.items[0]?.files.map(f => f.part_id)).toEqual(['listed-1', 'listed-2'])
    expect(calls).not.toContain('read_mail_file')
    expect(page.coverage.reports[0]?.gaps).toContain('Ambiguous filenames kept as separate metadata entries.')
  })

  it('holds an unknown line without reading a different mailbox', async () => {
    const { ctx, calls } = fixture(['quo:PN404'], [stored('01', { quo_id: 'SM1' })])
    const page = await run(ctx, {}, 'search_project_texts')
    expect(page.coverage.failed).toBe(1)
    expect(page.items).toHaveLength(0)
    expect(calls).not.toContain('messages')
  })

  it('filters a thread before opening mail and leaves a gap when a second cannot be fully paged', async () => {
    const { ctx, calls } = fixture([gmail], [], 4)
    const result = await run(ctx, { thread_id: 'thread-1' })
    expect(result.items.map(i => i.source_id)).toEqual(['abcd3', 'abcd1'])
    expect(calls.filter(v => v === 'read_mail')).toHaveLength(2)
    expect(result.conversations).toEqual([{ source: gmail, thread_id: 'thread-1', item_indexes: [0, 1] }])
    const invoke = ctx.invoke
    ctx.invoke = async (verb, input) => {
      const answer = await invoke(verb, input) as Row
      if (verb === 'search_mail') {
        const hits = (answer.hits as Row[]).slice(0, 1)
        return { accounts: [{ account: first, hits: hits.length, more: true }], hits }
      }
      return answer
    }
    const page = await run(ctx)
    const tied = await run(ctx, { cursor: page.next_cursor })
    expect(tied.coverage.capped).toBe(1)
    expect(tied.coverage.reports[0]?.gaps).toEqual([expect.stringContaining('could not advance')])
    expect(tied.items).toHaveLength(0)
  })
})

describe('repeat discovery', () => {
  it('uses adjacent half-open windows for a new reply and leaves other jobs out', async () => {
    const checkpoint = new Date(day + 1000).toISOString()
    const { ctx } = fixture(['messages'], [
      stored('01'), stored('02', { at: checkpoint }), stored('03', { at: checkpoint, jobs_ledger_id: 'unrelated' }),
    ])
    const before = await run(ctx, { until: checkpoint }, 'search_project_texts')
    const after = await run(ctx, { since: checkpoint }, 'search_project_texts')
    expect(before.items.map(i => i.source_id)).toEqual(['01'])
    expect(after.items.map(i => i.source_id)).toEqual(['02'])
    expect(after.items[0]?.thread_id).toEqual(before.items[0]?.thread_id)
  })

  it('preserves group and variant identities across preview clipping and rejects a different caller', async () => {
    const { ctx } = fixture(['messages'], [
      stored('01', { channel: 'email', body: 'A'.repeat(30000) }),
      stored('02', { channel: 'email', body: 'B'.repeat(30000) }),
    ])
    const one = await run(ctx, { limit: 1 }, 'find_job_conversations')
    const two = await run(ctx, { limit: 2 }, 'find_job_conversations')
    expect(one.items[0]?.fidelity).toBe('reconstructed')
    expect(two.items[0]?.fidelity).toBe('truncated')
    expect(two.groups[0]).toEqual(one.groups[0])
    expect(JSON.stringify(two, null, 1).length).toBeLessThan(80000)
    await expect(run({ ...ctx, userId: 'someone-else' }, { cursor: one.next_cursor }, 'find_job_conversations')).rejects.toThrow(/cursor/)
  })
})

it('restricts untagged text candidates to an explicitly selected channel without collecting a sibling project', async () => {
  const channel_id = '33333333-3333-4333-8333-333333333333'
  const fields = { channel_id, jobs_ledger_id: null, bid_id: null, project_id: null, estimate_id: null }
  const { ctx } = fixture(['messages'], [stored('first', fields), stored('second', { ...fields, project_id: 'other' })])
  const selection = { candidate_channel_id: channel_id, q: 'Orchid', since: '2024-01-01T00:00:00Z' }
  const page = await run(ctx, selection, 'search_project_texts')
  expect(page.items.map(i => i.source_id)).toEqual(['first'])
  expect(page.items[0]?.metadata.review_required).toBe(true)
  await expect(run(ctx, { ...selection, q: '' }, 'search_project_texts')).rejects.toThrow()
})
