// Read-only candidate discovery. A cursor is a position, never a grant or an item to import.
import type { MatterArgs as Row, MatterContext, MatterHandler } from './matterContext.ts'
import { startOfYmdInAppTzMs, calendarYmdInAppTzFromIso } from './gcKernels/utils/dateUtils.ts'
import { REPLY_MAX_CHARS, type RowFilter } from './devMcpDoor.ts'
import { BOXES_SETTINGS_KEY, MAILBOXES, parseBoxSettings, type BoxSettings } from './gcKernels/lib/messages/boxes.ts'

type FilePart = { part_id: string; name: string; mime_type: string; sha256?: string; text?: string; content_base64?: string }
type Item = {
  job_id: string; source: string; source_id: string; thread_id: string
  channel: 'email' | 'sms' | 'mms'; direction: 'inbound' | 'outbound' | 'unknown'
  sent_at: string; sender: string; recipients: string[]; subject: string; body: string
  files: FilePart[]; rfc_message_id?: string; in_reply_to?: string
  fidelity: 'reconstructed' | 'truncated'; metadata: Row
}
type Scan = {
  ctx: MatterContext; job: Row; from: number; to: number; snapshot: number
  q: string; candidate: string; thread: string; terms: string[]; files: string; boxes: BoxSettings | null
}
type Page = { items: Item[]; scanned: number; gaps: string[]; next: Row | null; capped?: boolean }
const str = (v: unknown) => typeof v === 'string' ? v : ''
const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []
const obj = (v: unknown): Row => v && typeof v === 'object' && !Array.isArray(v) ? v as Row : {}
const rows = (v: unknown) => Array.isArray(v) ? v.map(obj) : []
const unique = (values: string[]) => [...new Set(values.filter(Boolean))]
const iso = (ms: number) => new Date(ms).toISOString()
const eq = (column: string, value: string): RowFilter => ({ column, op: 'eq', value })
const size = (v: unknown) => JSON.stringify(v, null, 1).length
const hexDigest = async (v: unknown) => {
  const data = new TextEncoder().encode(JSON.stringify(v))
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}
function requireValue(ok: unknown, reason = 'Invalid discovery cursor. Restart this search.'): asserts ok {
  if (!ok) throw new Error(reason)
}
function instant(value: unknown, fallback: number) {
  if (value == null) return fallback
  if (/^\d{4}-\d\d-\d\d$/.test(str(value))) {
    const start = startOfYmdInAppTzMs(str(value))
    requireValue(calendarYmdInAppTzFromIso(iso(start)) === value, 'Invalid calendar date.')
    return start
  }
  requireValue(/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/i.test(str(value)), 'Use an ISO timestamp with a time zone.')
  const ms = Date.parse(str(value))
  requireValue(Number.isFinite(ms), 'Use an ISO timestamp with a time zone.')
  return ms
}
async function grants(ctx: MatterContext, matter_id: string, job_id: string) {
  const access = await ctx.archive('archive_sources', { matter_id })
  requireValue(ctx.userId && matter_id && job_id && !access.error && strings(access.job_ids).includes(job_id),
    'Matter or job access unavailable.')
  return strings(access.sources)
}

// Groups refer to item indexes. Never collapse different sources or conflicting copies into one import record.
async function groupItems(items: Item[]) {
  const groups = new Map<string, Map<string, number[]>>()
  const conversations = new Map<string, { source: string; thread_id: string; item_indexes: number[] }>()
  for (const [index, item] of items.entries()) {
    const { channel, sender, recipients, subject, body, files, sent_at, metadata, rfc_message_id } = item
    const threadKey = JSON.stringify([item.source, item.thread_id])
    const conversation = conversations.get(threadKey) ?? { source: item.source, thread_id: item.thread_id, item_indexes: [] as number[] }
    conversation.item_indexes.push(index)
    conversations.set(threadKey, conversation)
    const identity = rfc_message_id ? ['rfc', rfc_message_id.trim().replace(/^<|>$/g, '')]
      : metadata.quo_id ? ['quo', metadata.quo_id]
      : channel === 'email' ? ['possible_copy', sent_at, sender, subject, body]
      : ['record', item.source, item.source_id]
    const key = await hexDigest(identity)
    const version = await hexDigest([channel, sent_at, sender, recipients, subject, body, item.fidelity,
      files.map(f => [f.name, f.mime_type, f.sha256, f.text]), metadata.file_sizes])
    const versions = groups.get(key) ?? new Map<string, number[]>()
    versions.set(version, [...(versions.get(version) ?? []), index])
    groups.set(key, versions)
    metadata.group_basis = identity[0]
  }
  return {
    groups: [...groups].map(([group_id, versions]) => ({
      group_id, variants: [...versions].map(([variant_id, item_indexes]) => ({ variant_id, item_indexes })),
    })),
    conversations: [...conversations.values()],
  }
}

const MESSAGE_COLUMNS = [
  'id,at,jobs_ledger_id,bid_id,project_id,estimate_id,channel,channel_id,contact_id,direction,who_text,body,subject,mailbox',
  'quo_id,quo_rev,gmail_id,gmail_thread_id,rfc_message_id,mail_user_id',
  'contact_channels!messages_channel_id_fkey(value)',
  'message_attachments(id,sort_order,kind,name,mime,size_bytes,left_in_gmail,gmail_attachment_id)',
].join(',')

async function storedPage(scan: Scan, source: string, pos: Row, limit: number, texts: boolean): Promise<Page> {
  const { ctx, boxes, job, q, from, to, snapshot } = scan
  const quo = source.startsWith('quo:')
  const matching = !quo ? [] : MAILBOXES.filter(box => boxes?.[box].numberId && boxes[box].numberId === source.slice(4))
  const box = matching.length === 1 ? matching[0] : undefined
  if (quo) requireValue(box, 'Quo line unavailable.')
  const after = str(pos.after_id)
  const candidate = scan.candidate
  const byBid = !candidate && pos.by_bid === true
  requireValue((!byBid || job.bid_id) && (!after || /^[\w-]{1,64}$/.test(after)))
  const filters: RowFilter[] = [
    ...(candidate ? [eq('channel_id', candidate), ...['jobs_ledger_id','bid_id','project_id','estimate_id'].map(column => ({column, op: 'is' as const, value: null}))]
      : byBid ? [eq('bid_id', str(job.bid_id)), { column: 'jobs_ledger_id', op: 'is' as const, value: null }]
      : [eq('jobs_ledger_id', str(job.id))]),
    { column: 'channel', op: 'in', value: texts || quo ? ['text'] : ['email', 'text'] },
    { column: 'at', op: 'gte', value: iso(from) }, { column: 'at', op: 'lt', value: iso(to) },
    { column: 'created_at', op: 'lte', value: iso(snapshot) },
  ]
  if (box) filters.push(eq('mailbox', box))
  else filters.push({ column: 'quo_id', op: 'is', value: null })
  if (after) filters.push({ column: 'id', op: 'gt', value: after })
  const batch = await ctx.reader.rows('messages', { select: MESSAGE_COLUMNS, filters, order: [{ column: 'id' }], limit: limit + 1 })
  const items: Item[] = []
  const gaps = new Set<string>()
  let scanned = 0
  let last = after
  for (const row of batch.slice(0, limit)) {
    const email = row.channel === 'email'
    const linked = candidate ? row.channel_id === candidate && !row.jobs_ledger_id && !row.bid_id && !row.project_id && !row.estimate_id
      : byBid ? !row.jobs_ledger_id && row.bid_id === job.bid_id : row.jobs_ledger_id === job.id
    const at = Date.parse(str(row.at))
    requireValue(linked && (row.channel === 'text' || (email && !texts && !quo)) && at >= from && at < to && str(row.id) > last,
      'Stored message scope or ordering changed.')
    if (quo) requireValue(row.mailbox === box, 'Stored line changed.')
    last = str(row.id)
    scanned++
    // A Quo provider line can only be returned under its own explicit line grant.
    if (Boolean(row.quo_id) !== quo) continue
    const thread = str(row.gmail_thread_id) || [row.mailbox, row.contact_id, row.channel_id].join('/')
    if (scan.thread && thread !== scan.thread) continue
    const parts = rows(row.message_attachments).sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
    requireValue(parts.every(p => str(p.id)), 'Missing file identifier.')
    const files = parts.map(f => ({ part_id: str(f.id), name: str(f.name) || 'file', mime_type: str(f.mime) || 'application/octet-stream' }))
    const external = str(obj(row.contact_channels).value)
    const mailbox = MAILBOXES.find(m => m === row.mailbox)
    const own = mailbox && boxes ? (email ? boxes[mailbox].address : boxes[mailbox].phone) : ''
    const inbound = row.direction === 'in'
    const outbound = row.direction === 'out'
    const body = str(row.body)
    const subject = str(row.subject)
    const reasons = [candidate ? 'shared_channel_candidate_only' : byBid ? 'linked_bid' : 'linked_job']
    if (q) {
      const fields = { body, subject, participant: [external, own, str(row.who_text)].join(' '), filename: files.map(f => f.name).join(' ') }
      const hits = Object.entries(fields).filter(([, value]) => value.toLowerCase().includes(q.toLowerCase()))
      if (!hits.length) continue
      reasons.push(...hits.map(([key]) => key))
    }
    if (!own || !external) gaps.add('Participant addresses may be incomplete.')
    if (parts.some(p => p.left_in_gmail)) gaps.add('Some files are not stored in Messages.')
    items.push({
      source, source_id: quo ? str(row.quo_id) : last, job_id: str(job.id),
      thread_id: thread,
      channel: email ? 'email' : files.length ? 'mms' : 'sms',
      direction: inbound ? 'inbound' : outbound ? 'outbound' : 'unknown', sent_at: iso(at),
      sender: (inbound ? external : outbound ? own : '') || str(row.who_text),
      recipients: unique([inbound ? own : outbound ? external : '']), subject, body, files,
      rfc_message_id: str(row.rfc_message_id) || undefined, fidelity: 'reconstructed',
      metadata: {
        match_reasons: reasons, review_required: !!candidate || byBid || !email, message_id: last, contact_id: row.contact_id,
        channel_id: row.channel_id, mailbox: row.mailbox, who_text: row.who_text, mail_user_id: row.mail_user_id,
        gmail_id: row.gmail_id, quo_id: email ? undefined : row.quo_id, quo_rev: quo ? row.quo_rev : undefined,
        file_sizes: parts.map(p => p.size_bytes), file_status: parts.map(p => p.left_in_gmail),
        provider_parts: parts.map(p => p.gmail_attachment_id),
      },
    })
  }
  const next = batch.length > limit ? { after_id: last, by_bid: byBid } : !candidate && !byBid && job.bid_id ? { by_bid: true } : null
  return { items, scanned, next, gaps: [...gaps] }
}

async function readHit(scan: Scan, hit: Row, account: string, gaps: Set<string>): Promise<Item> {
  const { ctx, job } = scan
  const id = str(hit.id)
  const mail = obj(await ctx.invoke('read_mail', { account, id }))
  requireValue(mail.id === id && mail.account === account && typeof mail.text === 'string' && Array.isArray(mail.files))
  const parts = rows(mail.files)
  requireValue(!hit.thread_id || !mail.thread_id || mail.thread_id === hit.thread_id)
  const files: FilePart[] = []
  let truncated = mail.truncated === true
  for (const [index, part] of parts.entries()) {
    const name = str(part.name)
    const file: FilePart = { name, mime_type: str(part.mime) || 'application/octet-stream', part_id: str(part.part_id) || 'listed-' + (index + 1) }
    files.push(file)
    if (scan.files === 'metadata') continue
    if (!name || parts.filter(p => str(p.name).trim().toLowerCase() === name.trim().toLowerCase()).length !== 1) {
      gaps.add('Ambiguous filenames kept as separate metadata entries.')
      continue
    }
    if (index >= 2) {
      gaps.add('Only the first two files per email were requested.')
      continue
    }
    try {
      const asText = scan.files === 'text'
      const piece = obj(await ctx.invoke(asText ? 'read_mail_file_text' : 'read_mail_file',
        { account, id, name, offset: 0, ...(asText ? {} : { length: 4096 }) }))
      requireValue(piece.id === id && piece.name === name && piece.account === account && piece.offset === 0
        && piece.size_bytes === part.size && /^[a-f0-9]{64}$/i.test(str(piece.sha256)))
      file.sha256 = str(piece.sha256)
      if (asText) {
        requireValue(typeof piece.text === 'string')
        file.text = piece.text.slice(0, 4000).replace(/[\uD800-\uDBFF]$/, '')
        if (piece.next_offset != null || piece.pages_read !== piece.pages || file.text !== piece.text) {
          truncated = true
          gaps.add('Attachment text truncated.')
        }
      } else if (piece.next_offset === null && piece.length === piece.size_bytes && str(piece.content_base64)) {
        file.content_base64 = str(piece.content_base64)
      } else gaps.add('Files over 4096 bytes retained as metadata and hash only.')
    } catch {
      gaps.add('Attachment read failed. Metadata only.')
    }
  }
  const reasons = ['job_terms_in_gmail']
  const fields = { subject: str(mail.subject), body: str(mail.text), filename: files.map(f => f.name).join(' '),
    attachment_text: files.map(f => f.text).join(' ') }
  for (const [field, value] of Object.entries(fields)) {
    if (scan.terms.some(term => value.toLowerCase().includes(term.toLowerCase()))) reasons.push('job_term_in_' + field)
  }
  const labels = strings(mail.labels)
  const self = str(mail.from).toLowerCase() === account || str(mail.from).toLowerCase().endsWith('<' + account + '>')
  if (scan.q && files.some(f => f.text?.toLowerCase().includes(scan.q.toLowerCase()))) reasons.push('attachment_text')
  if (mail.truncated) gaps.add('Gmail body truncated.')
  return {
    job_id: str(job.id), source: 'gmail:' + account, source_id: id,
    thread_id: str(mail.thread_id) || str(hit.thread_id) || id, sent_at: iso(Date.parse(str(hit.date))),
    channel: 'email', direction: labels.includes('DRAFT') ? 'unknown' : labels.includes('SENT') || self ? 'outbound' : mail.from ? 'inbound' : 'unknown',
    sender: str(mail.from), recipients: unique([...strings(mail.to), ...strings(mail.cc)]),
    subject: str(mail.subject), body: mail.text, files,
    rfc_message_id: str(mail.rfc_message_id) || undefined, in_reply_to: str(mail.in_reply_to) || undefined,
    fidelity: truncated ? 'truncated' : 'reconstructed',
    metadata: { match_reasons: reasons, review_required: true, account, gmail_id: id, to: strings(mail.to), cc: strings(mail.cc),
      file_sizes: parts.map(p => p.size), labels, header_date: mail.date, references: mail.references },
  }
}

// search_mail exposes "more", not the Gmail token. Re-read the boundary second,
// excluding only already emitted IDs there. Never claim a saturated second is complete.
async function gmailPage(scan: Scan, source: string, pos: Row, limit: number): Promise<Page> {
  const { ctx, terms, q, from, to, thread } = scan
  const account = source.slice(6)
  const before = Number(pos.before ?? Math.ceil(to / 1000))
  const seen = new Set(strings(pos.seen))
  requireValue(Number.isSafeInteger(before) && before <= Math.ceil(to / 1000) && before > Math.floor(from / 1000)
    && seen.size <= 80 && [...seen].every(id => /^[\w-]{1,64}$/.test(id)))
  const max = Math.min(80, Math.max(12, seen.size + limit + 1))
  const anchor = '{' + terms.map(term => '"' + term + '"').join(' ') + '}'
  const query = [anchor, q && '"' + q + '"', from && 'after:' + (Math.floor(from / 1000) - 1), 'before:' + before].filter(Boolean).join(' ')
  const reply = obj(await ctx.invoke('search_mail', { accounts: [account], q: query, include_archived: true, max }))
  const [summary] = rows(reply.accounts)
  requireValue(summary?.account === account && typeof summary.more === 'boolean' && Array.isArray(reply.hits)
    && summary.hits === reply.hits.length && !rows(reply.refused).length, 'Gmail unavailable.')
  const items: Item[] = []
  const gaps = new Set<string>()
  const hits = rows(reply.hits)
  const time = (r: Row) => Date.parse(str(r.date))
  requireValue(hits.every(h => h.account === account && /^[\w-]{1,64}$/.test(str(h.id)) && time(h) < before * 1000))
  hits.sort((a, b) => time(b) - time(a) || str(a.id).localeCompare(str(b.id)))
  let boundary = before
  let scanned = 0
  let more = summary.more
  const emitted = new Set<string>()
  for (const hit of hits) {
    const id = str(hit.id)
    if (emitted.has(id) || seen.has(id)) continue
    if (items.length === limit) {
      more = true
      break
    }
    const second = Math.floor(time(hit) / 1000) + 1
    if (second !== boundary) seen.clear()
    boundary = second
    emitted.add(id)
    seen.add(id)
    scanned++
    if (time(hit) < from || time(hit) >= to || (thread && hit.thread_id !== thread)) continue
    items.push(await readHit(scan, hit, account, gaps))
  }
  requireValue(hits.length || !more, 'Gmail returned an empty partial page.')
  if (more && !scanned) {
    gaps.add('Gmail page could not advance. Narrow the search to recover omitted hits in this second.')
    boundary--
    seen.clear()
  }
  const next = more && boundary > Math.floor(from / 1000) ? { before: boundary, seen: [...seen] } : null
  return { items, scanned, gaps: [...gaps], next, capped: summary.more }
}

function position(cursor: unknown): Row {
  if (cursor == null) return {}
  requireValue(typeof cursor === 'string' && cursor.length <= 30000)
  try {
    const data = obj(JSON.parse(cursor))
    requireValue(typeof data.scope === 'string' && Number.isSafeInteger(data.snapshot) && Array.isArray(data.pending))
    return data
  } catch {
    throw new Error('Invalid discovery cursor. Restart this search.')
  }
}

function jobTerms(job: Row) {
  const clean = (s: string) => s.replace(/["\\{}\s]+/g, ' ').trim().slice(0, 64)
  const numbers = [str(job.click_number), str(job.hcp_number), ...strings(job.prior_numbers)].map(clean)
  return unique([clean(str(job.job_name)), clean(str(job.job_address)), ...numbers])
    .filter(s => s.length >= 4 && /[\p{L}\p{N}]/u.test(s)).slice(0, 4)
}

function fit(item: Item, budget: number, gaps: Set<string>) {
  if (size(item) <= budget) return
  gaps.add('Large preview truncated to fit. Use a smaller limit or request the selected source copy.')
  item.fidelity = 'truncated'
  const body = item.body
  item.body = ''
  if (size(item) > budget) {
    for (const file of item.files) {
      delete file.content_base64
      delete file.text
    }
  }
  const room = budget - size(item)
  requireValue(room >= 0, 'Metadata exceeds reply limit.')
  item.body = body.slice(0, room)
  while (size(item) > budget) item.body = item.body.slice(0, Math.floor(item.body.length / 2))
  // JSON with a dangling surrogate cannot be stored as jsonb.
  if (/[\uD800-\uDBFF]$/.test(item.body)) item.body = item.body.slice(0, -1)
}

export const discoverMatter: MatterHandler = async (name, args, ctx) => {
  const mail = name === 'search_project_mail'
  const texts = name === 'search_project_texts'
  requireValue(mail || texts || name === 'find_job_conversations', 'Unknown discovery action.')
  const matter = str(args.matter_id)
  const jobId = str(args.job_id)
  const allowed = await grants(ctx, matter, jobId)
  const supports = (s: string) => mail ? /^gmail:[^@\s]+@[^@\s]+$/.test(s) : s === 'messages' || /^quo:[\w-]+$/.test(s)
  const requested = args.sources ?? args.accounts
  requireValue(args.sources == null || args.accounts == null, 'Choose sources or accounts.')
  requireValue(requested == null || (Array.isArray(requested) && requested.length > 0 && requested.every(v => typeof v === 'string' && !!v.trim())),
    'Select one or more source keys or Gmail addresses.')
  const sources = unique(requested == null ? allowed.filter(supports) : strings(requested).map(s =>
    mail ? 'gmail:' + s.trim().toLowerCase().replace(/^gmail:/, '') : s.trim())).sort()
  requireValue(sources.length && sources.length <= 40 && sources.every(s => supports(s) && allowed.includes(s)),
    'Select 1–40 currently authorized sources for this action.')
  const limit = args.limit ?? 8
  requireValue(typeof limit === 'number' && Number.isInteger(limit) && limit >= 1 && limit <= 25, 'Use a limit from 1 to 25.')
  const q = str(args.q).trim()
  const thread = str(args.thread_id)
  requireValue((args.q == null || typeof args.q === 'string') && q.length <= 120 && (!mail || !/["\\{}\r\n]/.test(q)),
    'Use up to 120 literal search characters without Gmail operators, quotes or braces.')
  requireValue(args.thread_id == null || (thread && thread.length <= 256), 'Invalid thread_id.')
  const files = str(args.files ?? 'metadata')
  requireValue(['metadata', 'text', 'bytes'].includes(files) && (mail || files === 'metadata'), 'Use metadata, text or bytes for Gmail files.')
  const cursor = position(args.cursor)
  const snapshot = Number(cursor.snapshot ?? Date.now())
  requireValue(snapshot > 0 && snapshot <= Date.now())
  const from = instant(args.since, 0)
  const to = Math.min(instant(args.until, snapshot), snapshot)
  requireValue(from >= 0 && from < to, 'Use an earlier inclusive since and a later exclusive until.')
  const [job] = await ctx.reader.rows('jobs_ledger', {
    select: 'id,bid_id,click_number,hcp_number,prior_numbers,job_name,job_address', filters: [eq('id', jobId)], limit: 1,
  })
  requireValue(job && job.id === jobId, 'Selected job unavailable.')
  const terms = jobTerms(job)
  requireValue(!mail || terms.length, 'Job lacks a usable name, address or number for Gmail discovery.')
  const candidate = str(args.candidate_channel_id)
  requireValue(args.candidate_channel_id == null || (texts && /^[0-9a-f-]{36}$/i.test(candidate) && q.length >= 3 && from > 0),
    'Untagged text review requires a selected channel UUID, since and a specific search phrase.')
  const scope = await hexDigest([ctx.userId, name, matter, jobId, job.bid_id, sources, from, to, snapshot, terms, q, thread, files, candidate])
  requireValue(args.cursor == null || cursor.scope === scope)
  const pending: Row[] = args.cursor == null ? sources.map(source => ({ source })) : rows(cursor.pending)
  requireValue(pending.length > 0 && pending.length === unique(pending.map(p => str(p.source))).length
    && pending.every(p => sources.includes(str(p.source))))
  const gaps = new Set<string>()
  let boxes: BoxSettings | null = null
  if (!mail) {
    const [setting] = await ctx.reader.rows('app_settings', {
      select: 'value_text', filters: [eq('key', BOXES_SETTINGS_KEY)], limit: 1,
    }).catch(() => [])
    boxes = parseBoxSettings(str(setting?.value_text))
    if (!boxes) gaps.add('Box settings unavailable. Own addresses and Quo line mapping may be missing.')
    gaps.add(candidate ? 'Untagged shared-channel candidates only. Verify project and recipients individually before selecting.' : 'Linked job and bid records only. Stored media metadata only. Shared numbers require review.')
    gaps.add('Quo texts require a granted number ID and a matching configured mailbox. No live Quo refresh.')
  } else {
    gaps.add('Only granted Gmail accounts and matching messages. No full thread expansion or native MIME.')
    gaps.add('Listed file ordinals stand in for missing provider part IDs. Reply headers may be unavailable.')
  }
  const scan: Scan = { ctx, candidate, job, terms, from, to, snapshot, q, thread, files, boxes }
  const items: Item[] = []
  const reports: Row[] = []
  const count = Math.min(pending.length, 4, limit)
  const pageLimit = mail ? Math.min(limit, files === 'metadata' ? 8 : 3) : limit
  for (let i = 0; i < count && items.length < pageLimit; i++) {
    const pos = pending.shift()!
    const source = str(pos.source)
    const take = Math.max(1, Math.floor((pageLimit - items.length) / (count - i)))
    try {
      const page = mail ? await gmailPage(scan, source, pos, take) : await storedPage(scan, source, pos, take, texts)
      items.push(...page.items)
      if (page.next) pending.push({ source, ...page.next })
      reports.push({ source, scanned: page.scanned, matches: page.items.length, more: !!page.next,
        capped: !!page.capped, gaps: page.gaps })
    } catch {
      pending.push(pos)
      reports.push({ source, failed: true, more: true, gaps: ['Source or page unavailable. Retry at the same position.'] })
    }
  }
  items.sort((a, b) => a.sent_at.localeCompare(b.sent_at) || a.source.localeCompare(b.source) || a.source_id.localeCompare(b.source_id))
  // Fingerprint before clipping for transport so changing the limit does not change identities.
  const { groups, conversations } = await groupItems(items)
  for (const item of items) fit(item, Math.floor(48000 / items.length), gaps)
  const next_cursor = pending.length ? JSON.stringify({ scope, snapshot, pending }) : null
  const coverage = {
    checked_at: iso(Date.now()), snapshot: iso(snapshot), since: iso(from), until_exclusive: iso(to),
    sources, reports, omitted: allowed.filter(s => supports(s) && !sources.includes(s)),
    mailboxes: mail ? sources.length : 0, searched: reports.filter(r => !r.failed).length,
    pending_sources: pending.map(p => p.source), failed: reports.filter(r => r.failed).length,
    capped: reports.filter(r => r.capped).length, remaining_sources: pending.length,
    raw: items.length, grouped: groups.length, variants: groups.reduce((sum, g) => sum + g.variants.length, 0),
    reviewed: 0, imported: 0, originals_opened: 0,
    skipped: reports.reduce((n, r) => n + Number(r.scanned ?? 0), 0) - items.length,
    count_scope: 'page', query: q, thread_id: thread || null, gaps: [...gaps], ...(mail ? { job_terms: terms, files } : {}),
  }
  const result = { items, groups, conversations, next_cursor, coverage }
  requireValue((next_cursor?.length ?? 0) <= 30000 && size(result) < REPLY_MAX_CHARS, 'Response too large. Use fewer sources or a smaller limit.')
  const fresh = await grants(ctx, matter, jobId)
  requireValue([...sources, ...coverage.omitted].every(s => fresh.includes(s)), 'Source access changed. Restart this search.')
  return result
}
