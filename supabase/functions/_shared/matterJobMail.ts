/** Deliberately public to the job. Only the existing same-caller mail verbs may read or tag a thread. */
import { REPLY_MAX_CHARS } from './devMcpDoor.ts'
import type { MatterArgs, MatterContext, MatterHandler } from './matterContext.ts'

const MAX_THREADS = 10
const TTL = 15 * 60_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HASH = /^[0-9a-f]{64}$/
const encoder = new TextEncoder()
const audience = 'Everyone who can read the job’s Activity and notes may see the conversation, including quoted and forwarded text, recipients, files and original email.'
const effects = [
  'Tagging can add contacts, tie existing messages and name you on the conversation. Future replies can follow onto this job and affect Follow up.',
  'Saving from another person’s mailbox triggers an in-app notice to that owner. Gmail is unchanged.',
  'Only threads with new lines or ties are tagged. Existing messages can gain missing originals. Review the entire conversation before sharing.',
]

type Thread = { account: string; thread_id: string }
type Tag = Thread & { job: { jobs_ledger_id: string }; for_record: boolean }

function object(value: unknown): value is MatterArgs {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function selection(args: MatterArgs, applying: boolean) {
  const keys = ['destination', 'job_id', 'threads', 'for_record']
  if (applying) keys.push('plan_hash')
  if (args.destination !== 'job_visible' || Object.keys(args).some(k => !keys.includes(k))) {
    throw new Error('Explicit destination job_visible, job_id and threads are required. Only for_record is optional.')
  }
  if (typeof args.job_id !== 'string' || !UUID.test(args.job_id)) throw new Error('A Pipeline job_id UUID is required.')
  if (args.for_record !== undefined && typeof args.for_record !== 'boolean') throw new Error('for_record must be boolean.')
  if (!Array.isArray(args.threads) || !args.threads.length || args.threads.length > MAX_THREADS) {
    throw new Error(`Select 1 to ${MAX_THREADS} threads per plan.`)
  }
  const threads: Thread[] = []
  for (const item of args.threads) {
    if (!object(item) || Object.keys(item).some(k => k !== 'account' && k !== 'thread_id')
      || typeof item.account !== 'string' || item.account.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(item.account.trim())
      || typeof item.thread_id !== 'string' || !/^[A-Za-z0-9_-]{4,64}$/.test(item.thread_id.trim())) {
      throw new Error('Each thread needs only a mailbox account and Gmail thread_id.')
    }
    threads.push({ account: item.account.trim().toLowerCase(), thread_id: item.thread_id.trim() })
  }
  return { destination: 'job_visible', job_id: args.job_id.toLowerCase(), for_record: args.for_record !== false, threads }
}

// The outer token never exposes a reusable nested apply hash. The key is dedicated to this workflow.
async function signingKey() {
  const runtime = globalThis as typeof globalThis & { Deno?: { env: { get(name: string): string | undefined } } }
  const key = runtime.Deno?.env.get('JOB_MAIL_PLAN_KEY')?.trim()
  if (!key || key.length < 32) throw new Error('Job mail plan signing is unavailable.')
  return crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

function mail(value: unknown) {
  if (!object(value) || typeof value.gmailId !== 'string' || !value.gmailId
    || typeof value.from !== 'string' || typeof value.subject !== 'string'
    || (value.at !== null && typeof value.at !== 'string')) throw new Error('Invalid message preview.')
  const header = { gmail_id: value.gmailId, at: value.at, from: value.from, subject: value.subject }
  if (value.kind === 'write' && count(value.files) && (value.lands === 'record' || value.lands === 'followUp')) {
    return { ...header, kind: 'write' as const, files: value.files, lands: value.lands === 'record' ? 'record' : 'follow_up' }
  }
  if (value.kind === 'tie' && typeof value.tie === 'boolean' && typeof value.why === 'string') {
    return { ...header, kind: 'tie' as const, tie: value.tie, why: value.why }
  }
  if (value.kind === 'skip' && typeof value.why === 'string') return { ...header, kind: 'skip' as const, why: value.why }
  throw new Error('Unknown message action.')
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function matches(reply: MatterArgs, tag: Tag) {
  return !reply.error && reply.account === tag.account && reply.thread_id === tag.thread_id
    && object(reply.job) && reply.job.kind === 'pipeline' && reply.job.id === tag.job.jobs_ledger_id
    && (reply.for_record ?? false) === tag.for_record
}

async function preview(ctx: MatterContext, tag: Tag) {
  const p = await ctx.invoke('plan_mail_tag', { tag })
  if (!object(p) || !matches(p, tag) || !object(p.job) || p.job.key !== `pipeline:${tag.job.jobs_ledger_id}`
    || typeof p.job.name !== 'string' || typeof p.job.num !== 'string'
    || typeof p.plan_hash !== 'string' || !HASH.test(p.plan_hash) || !object(p.counts)
    || !Array.isArray(p.mails) || !p.mails.length || (p.moving_from !== null && typeof p.moving_from !== 'string')) {
    throw new Error('Invalid tag preview.')
  }
  const mails = p.mails.map(mail)
  const writes = mails.filter(m => m.kind === 'write')
  const counts = {
    lines: writes.length, tied: mails.filter(m => m.kind === 'tie' && m.tie).length,
    filed: writes.filter(m => m.lands === 'record').length, files: writes.reduce((n, m) => n + m.files, 0),
    skipped: mails.filter(m => m.kind === 'skip').length,
  }
  const reported = p.counts
  if (Object.entries(counts).some(([k, v]) => reported[k] !== v) || (tag.for_record && counts.lines !== counts.filed)
    || new Set(mails.map(m => m.gmail_id)).size !== mails.length) throw new Error('Inconsistent tag preview.')
  const job = { name: p.job.name, num: p.job.num, key: p.job.key }
  // The legacy planner also permits moves. A batch association never authorizes a reassignment.
  const moving = p.moving_from !== null || mails.some(m => m.kind === 'tie' && m.tie && m.why !== 'a line on the person is tied to this job')
  const status: 'held_move' | 'unchanged' | 'ready' = moving ? 'held_move' : counts.lines + counts.tied === 0 ? 'unchanged' : 'ready'
  return { hash: p.plan_hash, details: { job, counts, mails, moving_from: p.moving_from, status } }
}

type Preview = Awaited<ReturnType<typeof preview>>
type Row = Thread & Partial<Omit<Preview['details'], 'status'>> & {
  status: 'ready' | 'held_move' | 'unchanged' | 'duplicate' | 'unavailable' | 'unverified' | 'applied'
  reason?: string
  actual?: { lines: number; tied: number; files: number }
}

async function applyOne(ctx: MatterContext, tag: Tag, plan: Preview): Promise<Pick<Row, 'status' | 'reason' | 'actual'>> {
  // apply_mail_tag checks its own commitment again, including changes caused by earlier rows.
  try {
    const done = await ctx.invoke('apply_mail_tag', { tag, plan_hash: plan.hash })
    if (!object(done) || !matches(done, tag) || done.job_key !== plan.details.job.key
      || !count(done.lines) || !count(done.tied) || !count(done.files)) throw new Error('Unconfirmed tag.')
    const actual = { lines: done.lines, tied: done.tied, files: done.files }
    const { counts, mails } = plan.details
    // Verify the planned lines on a fresh read. Never blindly retry a tag after an uncertain write.
    const after = await preview(ctx, tag)
    const present = new Set(after.details.mails.filter(m => m.kind === 'tie' && !m.tie && m.why === 'already on this job').map(m => m.gmail_id))
    const confirmed = mails.every(m => m.kind === 'skip' || (m.kind === 'tie' && !m.tie) || present.has(m.gmail_id))
    if (!confirmed || after.details.moving_from !== null || actual.lines !== counts.lines || actual.tied !== counts.tied || actual.files !== counts.files) {
      return { status: 'unverified', actual, reason: 'The saved lines or file counts differ from the plan. Check the job before retrying.' }
    }
    return { status: 'applied', actual }
  } catch {
    return { status: 'unverified', reason: 'Tag refused or save could not be verified. Check the job for partial changes and plan again.' }
  }
}

export const jobMailImport: MatterHandler = async (name, args, ctx) => {
  const applying = name === 'apply_job_mail_import'
  if (!applying && name !== 'plan_job_mail_import') throw new Error('Unknown job mail action.')
  if (!ctx.userId?.trim()) throw new Error('Sign in to share job mail.')
  const input = selection(args, applying)
  const token = typeof args.plan_hash === 'string' ? /^(\d{13})\.([0-9a-f]{64})$/.exec(args.plan_hash) : null
  const issued = token ? Number(token[1]) : Date.now()
  if (applying && (!token || issued > Date.now() || Date.now() - issued > TTL)) throw new Error('Missing or expired job mail plan. Plan again.')
  const key = await signingKey()
  const rows: Row[] = []
  const ready: { row: Row; tag: Tag; plan: Preview }[] = []
  const seen = new Set<string>()
  for (const thread of input.threads) {
    const identity = JSON.stringify(thread)
    if (seen.has(identity)) {
      rows.push({ ...thread, status: 'duplicate' })
      continue
    }
    seen.add(identity)
    const tag = { ...thread, job: { jobs_ledger_id: input.job_id }, for_record: input.for_record }
    try {
      const plan = await preview(ctx, tag)
      const row: Row = { ...thread, ...plan.details }
      if (row.status === 'ready') ready.push({ row, tag, plan })
      if (row.status === 'held_move') row.reason = 'Review reassignment individually in Messages.'
      rows.push(row)
    } catch {
      rows.push({ ...thread, status: 'unavailable', reason: 'Could not verify mailbox, job access or tag preview. Check access and plan again.' })
    }
  }

  // replyText cuts large JSON. Leave room for the summary and each possible per-thread failure.
  if (JSON.stringify(rows, null, 1).length + 4096 + rows.length * 512 > REPLY_MAX_CHARS) {
    throw new Error('The full preview will not fit in one reply. Select fewer threads.')
  }
  // Rebuild the entire batch, including omissions, before the first write. Do not accept caller-supplied previews.
  const commitment = encoder.encode(JSON.stringify(['job_mail_import/v1', ctx.userId, issued, input, audience, effects, rows, ready.map(r => r.plan.hash)]))
  let plan_hash: string | undefined
  if (applying) {
    const signature = Uint8Array.from(token?.[2]?.match(/../g) ?? [], byte => parseInt(byte, 16))
    if (Date.now() - issued > TTL || !await crypto.subtle.verify('HMAC', key, signature, commitment)) {
      throw new Error('Job mail plan is stale or belongs to another caller. No tags applied. Plan again.')
    }
    for (const { row, tag, plan } of ready) Object.assign(row, await applyOne(ctx, tag, plan))
  } else {
    const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, commitment))
    plan_hash = issued + '.' + Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join('')
  }
  const total = (status: Row['status']) => rows.filter(r => r.status === status).length
  const failed = total('unavailable') + total('unverified')
  const next = !applying && ready.length
    ? 'Review visibility, notices and every ready thread. To share, repeat this input with plan_hash using apply_job_mail_import.'
    : failed ? 'Check failures and any partial saves before planning remaining threads again.'
    : total('held_move') ? 'Review held moves individually in Messages.' : 'No further tags are pending.'
  return {
    ...(applying ? {} : { plan_hash, expires_at: new Date(issued + TTL).toISOString() }),
    destination: input.destination, job_id: input.job_id, for_record: input.for_record, audience, effects,
    follow_up: input.for_record ? 'Current new lines are filed for the record.' : 'Recent inbound mail can open Follow up.',
    counts: {
      raw: rows.length, grouped: seen.size, previewed: seen.size - total('unavailable'), duplicates: total('duplicate'), ready: total('ready'), imported: total('applied'),
      skipped: total('duplicate') + total('unchanged'), held: total('held_move'), failed,
      remaining: total('ready') + total('held_move') + failed,
    },
    rows, next,
  }
}
