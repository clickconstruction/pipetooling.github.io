/** Re-open selected copies under current credentials on BOTH plan and apply. No mailbox writes. */
import { BOXES_SETTINGS_KEY, parseBoxSettings, MAILBOXES } from './gcKernels/lib/messages/boxes.ts'
import { gmailAttachment, gmailMessage, gmailMessageRaw } from './gmail.ts'
import { base64UrlBytes, readGmailMessage } from './gcKernels/lib/emailIn/gmailMessage.ts'
import { bytesToBase64 } from './devMcpMailFile.ts'
import type { MatterArgs, MatterContext } from './matterContext.ts'

type Services = {
  token: (address: string) => Promise<string>
  media: (path: string) => Promise<Uint8Array>
}
type Ref = { job_id: string; source: string; source_id: string; reason: string }
const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message) }
const digest = async (bytes: Uint8Array) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))), b => b.toString(16).padStart(2, '0')).join('')
const MAX = 6 * 1024 * 1024

export async function nativeEmail(ref: Ref, services: Pick<Services, 'token'>, excludeDraft = false) {
  const account = ref.source.slice(6)
  check(/^[a-f0-9]+$/i.test(ref.source_id), 'Select the Gmail message ID.')
  const token = await services.token(account)
  const [msg, raw] = await Promise.all([gmailMessage(token, ref.source_id), gmailMessageRaw(token, ref.source_id)])
  check(msg.id === ref.source_id && raw.id === msg.id && raw.raw, 'Original unavailable. Review this source separately.')
  const email = readGmailMessage(msg)
  if (excludeDraft) check(!email.labels.includes('DRAFT'), 'Draft held.')
  const original = base64UrlBytes(raw.raw!)
  check(email.at && original.length > 0 && original.length <= MAX, 'Missing date or original exceeds the per-call limit.')
  const files: MatterArgs[] = []
  for (const f of email.files) {
    const data = f.data ?? (f.attachmentId ? (await gmailAttachment(token, msg.id, f.attachmentId)).data : undefined)
    const bytes = data ? base64UrlBytes(data) : null
    if (excludeDraft) check(!!bytes?.length, 'Attachment unavailable.')
    files.push({ part_id: f.partId || f.attachmentId || String(files.length + 1), name: f.name, mime_type: f.mime,
      ...(bytes ? { content_base64: bytesToBase64(bytes), sha256: await digest(bytes) } : { unavailable: true }) })
  }
  return { ...ref, thread_id: email.threadId || msg.id, channel: 'email',
    direction: email.labels.includes('SENT') || email.from?.address.toLowerCase() === account ? 'outbound' : 'inbound',
    sent_at: email.at, sender: email.from?.address || '', recipients: [...email.to, ...email.cc].map(x => x.address),
    subject: email.subject, body: email.text, files, fidelity: 'original', original_base64: bytesToBase64(original),
    rfc_message_id: email.headers['message-id'], in_reply_to: email.headers['in-reply-to'],
    metadata: { references: email.headers.references, original_sha256: await digest(original) } }
}

async function storedMessage(ref: Ref, ctx: MatterContext, services: Services) {
  const isQuo = ref.source.startsWith('quo:')
  const matches = await ctx.reader.rows('messages', {
    select: 'id,at,channel,direction,channel_id,contact_id,jobs_ledger_id,subject,body,who_text,gmail_thread_id,rfc_message_id,quo_id,bid_id,project_id,estimate_id,mailbox',
    filters: [{ column: isQuo ? 'quo_id' : 'id', op: 'eq', value: ref.source_id }], limit: 2,
  })
  const m = matches[0]
  if (!m) throw new Error('Message unavailable.')
  check(matches.length === 1 && ['text', 'email'].includes(String(m.channel)), 'Message unavailable or ambiguous.')
  check(Boolean(m.quo_id) === isQuo, 'Use the authorized provider source for this message.')
  const [settings] = await ctx.reader.rows('app_settings', { select: 'value_text',
    filters: [{ column: 'key', op: 'eq', value: BOXES_SETTINGS_KEY }], limit: 1 })
  const boxes = parseBoxSettings(String(settings?.value_text ?? ''))
  const box = MAILBOXES.find(key => key === m.mailbox)
  if (isQuo) check(m.channel === 'text' && box && boxes?.[box].numberId === ref.source.slice(4), 'Check the selected Quo line.')
  const own = box && boxes ? (m.channel === 'text' ? boxes[box].phone : boxes[box].address) : ''
  check(m.jobs_ledger_id || m.bid_id || (!m.project_id && !m.estimate_id && m.channel === 'text'),
    'Review unlinked or cross-project messages separately.')
  if (!m.jobs_ledger_id && m.bid_id) {
    const [job] = await ctx.reader.rows('jobs_ledger', { select: 'id,bid_id', filters: [{ column: 'id', op: 'eq', value: ref.job_id }], limit: 1 })
    check(job?.bid_id === m.bid_id, 'The linked bid does not match the selected job.')
  }
  check(!m.jobs_ledger_id || m.jobs_ledger_id === ref.job_id, 'This message is linked to a different job.')
  const [contact] = m.channel_id ? await ctx.reader.rows('contact_channels', { select: 'value', filters: [{ column: 'id', op: 'eq', value: String(m.channel_id) }], limit: 1 }) : []
  const attachments = await ctx.reader.rows('message_attachments', {
    select: 'id,name,mime,bucket_path,size_bytes', filters: [{ column: 'message_id', op: 'eq', value: String(m.id) }],
    order: [{ column: 'id' }], limit: 100,
  })
  check(attachments.length < 100, 'Check remaining attachments before import.')
  const files: MatterArgs[] = []
  let size = 0
  for (const f of attachments) {
    const file = { part_id: f.id, name: f.name, mime_type: f.mime || 'application/octet-stream' }
    if (!f.bucket_path || Number(f.size_bytes) > MAX) { files.push({ ...file, unavailable: true }); continue }
    try {
      const bytes = await services.media(String(f.bucket_path))
      size += bytes.length
      check(size <= MAX && bytes.length, 'Media limit reached.')
      files.push({ ...file, content_base64: bytesToBase64(bytes), sha256: await digest(bytes) })
    } catch { files.push({ ...file, unavailable: true }) }
  }
  const out = m.direction === 'out'
  const peer = String(contact?.value || '')
  return { ...ref, thread_id: m.gmail_thread_id || [m.mailbox, m.contact_id, m.channel_id].join('/'), channel: m.channel === 'text' ? (files.length ? 'mms' : 'sms') : 'email',
    direction: out ? 'outbound' : m.direction === 'in' ? 'inbound' : 'unknown', sent_at: m.at,
    sender: (out ? own : peer) || m.who_text || '', recipients: [out ? peer : own].filter(Boolean), subject: m.subject || '', body: m.body, files,
    rfc_message_id: m.rfc_message_id, fidelity: 'reconstructed',
    metadata: { message_id: m.id, quo_id: m.quo_id, bid_id: m.bid_id, project_id: m.project_id } }
}

export async function selectedCopies(args: MatterArgs, ctx: MatterContext, services: Services) {
  const refs = args.refs
  if (!Array.isArray(refs) || refs.length < 1 || refs.length > 25 || args.items !== undefined) throw new Error('Select 1–25 reviewed references without inline items.')
  const { sources, job_ids: jobs } = await ctx.archive('archive_sources', { matter_id: args.matter_id })
  const items: MatterArgs[] = []
  let total = 0
  for (const r of refs) {
    if (!r || typeof r !== 'object' || typeof r.reason !== 'string' || !r.reason.trim() || typeof r.source_id !== 'string' ||
      typeof r.source !== 'string' || !Array.isArray(sources) || !sources.includes(r.source) || !Array.isArray(jobs) || !jobs.includes(r.job_id))
      throw new Error('Check selected job, source grant and review reason.')
    const ref: Ref = { job_id: r.job_id, source: r.source, source_id: r.source_id, reason: r.reason.trim() }
    if (ref.source !== 'messages' && !ref.source.startsWith('quo:') && !ref.source.startsWith('gmail:')) throw new Error('Use the matching source importer.')
    const copy = ref.source.startsWith('gmail:') ? await nativeEmail(ref, services) : await storedMessage(ref, ctx, services)
    total += JSON.stringify(copy).length
    check(total <= MAX * 3, 'Split these records into smaller batches.')
    items.push(copy)
  }
  return items
}
