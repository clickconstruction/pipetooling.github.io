import { gmailMessagePage, gmailMessageHeaders, gmailThreadHeaders, GmailError } from './gmail.ts'
import { nativeEmail } from './matterNative.ts'
import { readGmailMessage, type GmailMessage } from './gcKernels/lib/emailIn/gmailMessage.ts'
import { startOfYmdInAppTzMs } from './gcKernels/utils/dateUtils.ts'

type Cursor = {
  after?: number
  searching?: boolean
  before?: number
  page?: string
  current?: string
  tag?: string
  index?: number
}
export type Watch = {
  source: string
  job_id: string
  since: string
  title?: string
  address?: string
  numbers: (string | number | null)[]
  linked?: string
  requested?: string
  checkpoint: Cursor
}
type Header = GmailMessage & { snippet?: string }
type Ports = {
  known: (refs: string[]) => Promise<string[]>
  find: (query: string, page?: string) => Promise<{ messages?: { id: string }[]; nextPageToken?: string }>
  thread: (id: string) => Promise<{ messages?: Header[] }>
  header: (id: string) => Promise<Header>
  capture: (id: string, reason: string) => Promise<unknown>
}
const headers = ['From', 'Subject', 'Date', 'Message-ID']
export function mailPorts(token: string, w: Watch, known: Ports['known']): Ports {
  return {
    known,
    find: (query, page) => gmailMessagePage(token, query, 4, page, true),
    thread: (id) => gmailThreadHeaders(token, id, headers),
    header: (id) => gmailMessageHeaders(token, id, headers),
    capture: (source_id, reason) =>
      nativeEmail({ job_id: w.job_id, source: w.source, source_id, reason }, { token: async () => token }, true),
  }
}
const clean = (s: unknown) =>
  String(s ?? '')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
const numbers = (w: Watch) => [...new Set(w.numbers.map(clean).filter((n) => n && n.length <= 40))].slice(0, 16)
const terms = (w: Watch) =>
  [clean(w.title), clean(w.address?.split(',')[0])].filter((x) => x.length >= 5).map((x) => x.slice(0, 120))
export function matchReason(w: Watch, subject: string, snippet: string) {
  const hay = ' ' + clean(subject + ' ' + snippet) + ' '
  const site = terms(w).some((t) => hay.includes(' ' + t + ' '))
  const number = numbers(w).some((n) => ['jp', 'jp ', 'job ', 'job number '].some((p) => hay.includes(' ' + p + n + ' ')))
  return site && number ? 'Job number and site' : 'Possible match'
}
export async function scanPage(w: Watch, ports: Ports, time = Date.now()) {
  const cursor = w.checkpoint
  let checkpoint: Cursor = { ...cursor }
  let ids: string[],
    more = true
  const start = Math.floor(startOfYmdInAppTzMs(w.since) / 1000) - 1
  if (w.requested) {
    ids = [w.requested]
  } else if (w.linked) {
    if (!/^[a-f0-9]+$/i.test(w.linked)) throw new Error('Invalid linked thread')
    let all: Header[]
    try {
      all = (await ports.thread(w.linked)).messages ?? []
    } catch (e) {
      if (!(e instanceof GmailError) || e.status !== 404) throw e
      return {
        checkpoint: { tag: w.linked, after: cursor.after },
        more,
        rows: [{ ref: w.linked, failed: true, reason: 'Linked thread no longer available' }],
      }
    }
    const i = cursor.current === w.linked ? (cursor.index ?? 0) : 0
    ids = all.slice(i, i + 4).map((x) => x.id)
    checkpoint = i + 4 < all.length ? { ...cursor, current: w.linked, index: i + 4 } : { after: cursor.after, tag: w.linked }
  } else {
    const queryTerms = [...new Set([...terms(w), ...numbers(w).flatMap((n) => ['JP' + n, 'job ' + n])])]
    if (!queryTerms.length) throw new Error('Missing identifiers')
    const before = cursor.before ?? Math.floor(time / 1000)
    const after = Math.max(start, (cursor.after ?? start) - 3600)
    const query = [
      'in:anywhere',
      '-in:drafts',
      'after:' + after,
      'before:' + before,
      '{' + queryTerms.map((t) => '"' + t + '"').join(' ') + '}',
    ].join(' ')
    const page = await ports.find(query, cursor.page)
    ids = (page.messages ?? []).map((x) => x.id)
    more = !!page.nextPageToken
    checkpoint = more ? { searching: true, page: page.nextPageToken, before, after: cursor.after } : { after: before }
  }
  if (ids.some((id) => !/^[a-f0-9]+$/i.test(id))) throw new Error('Invalid mail id')
  const known = new Set(await ports.known(ids))
  const rows: Record<string, unknown>[] = []
  for (const ref of ids) {
    if (known.has(ref)) continue
    let header: Header
    try {
      header = await ports.header(ref)
    } catch (e) {
      if (!(e instanceof GmailError) || e.status !== 404) throw e
      rows.push({ ref, failed: true, reason: 'Message unavailable' })
      continue
    }
    if (header.id !== ref || (w.linked && !w.requested && w.linked !== header.threadId)) throw new Error('Message changed')
    if (header.labelIds?.includes('DRAFT')) {
      if (w.requested) rows.push({ ref, failed: true, reason: 'Draft excluded from capture' })
      continue
    }
    const email = readGmailMessage(header)
    const subject = email.subject || '(no subject)'
    const snippet = header.snippet ?? ''
    const reason = w.requested ? 'Reviewed selection' : w.linked ? 'Linked job thread' : matchReason(w, subject, snippet)
    const row = { ref, thread: header.threadId, subject, sender: email.from?.address, snippet, reason }
    if (reason === 'Possible match') rows.push(row)
    else {
      try {
        rows.push({ ...row, record: await ports.capture(ref, reason) })
      } catch {
        rows.push({ ...row, failed: true, reason: 'Original or attachment unavailable. Review size and access.' })
      }
    }
  }
  return { checkpoint, more, rows }
}
