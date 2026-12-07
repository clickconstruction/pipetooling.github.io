/**
 * Sent copies (v2.4554) — the reads and the writes. The rules are `sentCopies.ts`.
 *
 * Filing is best effort and never throws: a send must not fail, or wait, because its copy
 * could not be kept. When the copy cannot be stored the row is still written, with no path,
 * so the list says it went and that the copy was not kept.
 *
 * `sent_documents` is applied after the client ships (docs/migrations). Until then a filing
 * quietly does nothing and a read answers no rows.
 */
import { supabase } from '../supabase'
import { openHtmlPrintWindow, openHtmlWindowWhenReady } from '../jobsDocuments/printWindow'
import { fileNameOf, openOrSaveFromStorage } from '../storageSave'
import { type SentCopy, type SentCopyBody, type SentCopyStored, type SentFiling, type SentKindGroup, parseSentCopy, sentCopyDoor, sentCopyFrameHtml, sentCopyPath, sentDocumentInsert, sentKindGroupFilter, sentSearchFilter } from './sentCopies'
import type { SentCopyAboutBid, SentCopyAboutJob, SentCopyAboutMaps } from './sentCopyAbout'
import { announceSentCopy } from './sentCopyEvents'

/** The private bucket the copies live in: `<sent_documents.id>/<file>`. */
export const SENT_COPIES_BUCKET = 'sent-documents'

const SENT_COLS_BASE = 'id, kind, title, how, recipient_name, recipient_emails, subject, source_table, source_id, copy_path, copy_type, copy_hash, attachments, sent_at, sent_by_name, job_ids, bid_id'
// `source_snapshot` (v2.4714) is applied after the client ships: a database without it answers
// 42703 on a read and PGRST204 on a write, and the call goes again without the column.
const SENT_COLS = `${SENT_COLS_BASE}, source_snapshot`
const isUnknownColumn = (code: string | undefined): boolean => code === '42703' || code === 'PGRST204'

/** The table is not in the generated types until its migration is applied. */
const table = () => supabase.from('sent_documents' as never)

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return ''
  }
}

/** The copy in the bucket: the one already kept for this same page when there is one, else a new file. Null when it cannot be kept. */
async function storeCopy(rowId: string, kind: string, body: SentCopyBody): Promise<SentCopyStored | null> {
  const blob = 'html' in body ? new Blob([body.html], { type: 'text/html' }) : body.blob
  const type = 'html' in body ? 'text/html' : body.contentType || blob.type || 'application/octet-stream'
  const hash = await sha256Hex(await blob.arrayBuffer())
  if (hash) {
    // A second print of the same page points at the first copy. Only the office can read the
    // table, so anyone else simply keeps a copy of their own.
    const { data } = await table().select('copy_path, copy_type, copy_bytes').eq('kind', kind).eq('copy_hash', hash).not('copy_path', 'is', null).limit(1)
    const kept = ((data ?? []) as unknown as Array<{ copy_path: string | null; copy_type: string | null; copy_bytes: number | null }>)[0]
    if (kept?.copy_path) return { path: kept.copy_path, type: kept.copy_type || type, hash, bytes: kept.copy_bytes ?? blob.size }
  }
  const path = sentCopyPath(rowId, body)
  const { error } = await supabase.storage.from(SENT_COPIES_BUCKET).upload(path, blob, { contentType: type, upsert: false })
  if (error) return null
  return { path, type, hash, bytes: blob.size }
}

/**
 * File one send: keep the copy, then write the row. Resolves to whether the row was written.
 * A written row is announced (`sentCopyEvents.ts`), so an open list about its job reads again.
 * Never throws. Call it without awaiting from a click that must stay quick.
 */
export async function fileSentCopy(filing: SentFiling, body: SentCopyBody | null): Promise<boolean> {
  try {
    const id = crypto.randomUUID()
    if (!sentDocumentInsert(id, filing, null)) return false
    const stored = body ? await storeCopy(id, filing.kind, body).catch(() => null) : null
    const row = sentDocumentInsert(id, filing, stored)
    if (!row) return false
    let { error } = await table().insert(row as never)
    if (error && isUnknownColumn(error.code) && 'source_snapshot' in row) {
      const { source_snapshot: _snapshot, ...without } = row
      ;({ error } = await table().insert(without as never))
    }
    // The row is written: an open list about one of its jobs reads again (finding 1020).
    if (!error) announceSentCopy(Array.isArray(row.job_ids) ? (row.job_ids as string[]) : [])
    return !error
  } catch {
    return false
  }
}

/**
 * Print a page and file it: a print counts as a send. False when the print window was
 * blocked, as `openHtmlPrintWindow`; nothing is filed then.
 */
export function printAndFile(html: string, filing: Omit<SentFiling, 'how'>): boolean {
  if (!openHtmlPrintWindow(html)) return false
  void fileSentCopy({ ...filing, how: 'print' }, { html })
  return true
}

/**
 * `printAndFile` for a page that needs a moment to build (a signed waiver reads its stored ink
 * first): the window opens inside the click, prints when the page is ready, and the page that
 * printed is filed. False when the popup was blocked or the page could not be built.
 */
export async function printWhenReadyAndFile(build: () => Promise<string>, filing: Omit<SentFiling, 'how'>): Promise<boolean> {
  let printed: string | null = null
  const ok = await openHtmlWindowWhenReady(
    async () => {
      printed = await build()
      return printed
    },
    { print: true },
  )
  if (ok && printed != null) void fileSentCopy({ ...filing, how: 'print' }, { html: printed })
  return ok
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * `printAndFile` for a PDF (v2.4913): the tab opens inside the click and says what it is building,
 * the PDF lands in it for the viewer to print, and the PDF is filed. A PDF prints with no
 * "about:blank" in its footer, as a page from a blank window does. 'blocked' when the tab was
 * refused, 'failed' when the PDF could not be built; nothing is filed then.
 */
export async function printPdfAndFile(build: () => Promise<{ blob: Blob; fileName: string }>, filing: Omit<SentFiling, 'how'>, building: string): Promise<'opened' | 'blocked' | 'failed'> {
  const win = window.open('', '_blank')
  if (!win) return 'blocked'
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(building)}</title></head><body style="font:14px system-ui,sans-serif;margin:2rem;color:#4b5563">${escapeHtml(building)}</body></html>`)
  win.document.close()
  try {
    const { blob, fileName } = await build()
    const url = URL.createObjectURL(blob)
    win.location.href = url
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    void fileSentCopy({ ...filing, how: 'print' }, { blob, fileName, contentType: 'application/pdf' })
    return 'opened'
  } catch {
    win.close()
    return 'failed'
  }
}

/** Everything sent about one job, newest first. A read that fails is no rows. */
export async function loadSentCopiesForJob(jobId: string): Promise<SentCopy[]> {
  try {
    const read = (cols: string) => table().select(cols).contains('job_ids', [jobId]).order('sent_at', { ascending: false }).limit(500)
    let { data, error } = await read(SENT_COLS)
    if (error && isUnknownColumn(error.code)) ({ data, error } = await read(SENT_COLS_BASE))
    if (error) return []
    return ((data ?? []) as unknown[]).map(parseSentCopy).filter((r): r is SentCopy => !!r)
  } catch {
    return []
  }
}

/** How many job ids one read asks about, and how many rows it takes: a read that fills its limit says it is not whole. */
const PRINTS_JOBS_A_READ = 50
const PRINTS_ROWS_A_READ = 1000

/**
 * The prints of these kinds about any of these jobs, newest first (punch list #362, step 7). Unlike the lists
 * above, a read that fails is `null` and not no rows: a caller that asks whether a paper printed must tell "none
 * filed" from "could not read". `whole` is false when a read filled its limit, so older prints may be missing.
 */
export async function loadSentPrintsForJobs(kinds: readonly string[], jobIds: readonly string[]): Promise<{ copies: SentCopy[]; whole: boolean } | null> {
  const ids = [...new Set(jobIds.filter(Boolean))]
  if (kinds.length === 0 || ids.length === 0) return { copies: [], whole: true }
  try {
    const byId = new Map<string, SentCopy>()
    let whole = true
    for (let i = 0; i < ids.length; i += PRINTS_JOBS_A_READ) {
      const some = ids.slice(i, i + PRINTS_JOBS_A_READ)
      const read = (cols: string) => table().select(cols).in('kind', [...kinds]).eq('how', 'print').overlaps('job_ids', some).order('sent_at', { ascending: false }).limit(PRINTS_ROWS_A_READ)
      let { data, error } = await read(SENT_COLS)
      if (error && isUnknownColumn(error.code)) ({ data, error } = await read(SENT_COLS_BASE))
      if (error) return null
      const rows = (data ?? []) as unknown[]
      if (rows.length >= PRINTS_ROWS_A_READ) whole = false
      for (const row of rows) {
        const copy = parseSentCopy(row)
        if (copy) byId.set(copy.id, copy)
      }
    }
    return { copies: [...byId.values()].sort((x, y) => (x.sentAt < y.sentAt ? 1 : x.sentAt > y.sentAt ? -1 : 0)), whole }
  } catch {
    return null
  }
}

/** The copies filed from one record (v2.5997, #206 PR 4): a sent estimate's letters again. Empty when it cannot read. */
export async function loadSentCopiesForSource(sourceTable: string, sourceId: string): Promise<SentCopy[]> {
  try {
    const read = (cols: string) => table().select(cols).eq('source_table', sourceTable).eq('source_id', sourceId).order('sent_at', { ascending: false }).limit(100)
    let { data, error } = await read(SENT_COLS)
    if (error && isUnknownColumn(error.code)) ({ data, error } = await read(SENT_COLS_BASE))
    if (error) return []
    return ((data ?? []) as unknown[]).map(parseSentCopy).filter((r): r is SentCopy => !!r)
  } catch {
    return []
  }
}

/**
 * The emails that went to any of these addresses, newest first, with the bid and the Pipeline jobs each names: the
 * Messages thread's overlay (cut 1), which reads them into the thread of each person they went to. A read only; the
 * copies stay here and nothing is written into `messages`. Answers no rows when it cannot read, as the job's list does.
 */
export async function loadSentEmailsTo(addresses: readonly string[]): Promise<Array<SentCopy & { bidId: string | null; jobIds: string[] }>> {
  const wanted = [...new Set(addresses.flatMap((a) => [a.trim(), a.trim().toLowerCase()]).filter(Boolean))]
  if (wanted.length === 0) return []
  try {
    const read = (cols: string) =>
      table().select(`${cols}, bid_id, job_ids`).eq('how', 'email').overlaps('recipient_emails', wanted).order('sent_at', { ascending: false }).limit(2000)
    let { data, error } = await read(SENT_COLS)
    if (error && isUnknownColumn(error.code)) ({ data, error } = await read(SENT_COLS_BASE))
    if (error) return []
    return ((data ?? []) as unknown[]).flatMap((raw) => {
      const copy = parseSentCopy(raw)
      if (!copy) return []
      const r = raw as { bid_id?: unknown; job_ids?: unknown }
      const jobIds = Array.isArray(r.job_ids) ? r.job_ids.filter((j): j is string => typeof j === 'string' && j !== '') : []
      return [{ ...copy, bidId: typeof r.bid_id === 'string' && r.bid_id ? r.bid_id : null, jobIds }]
    })
  } catch {
    return []
  }
}

async function copyText(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(SENT_COPIES_BUCKET).download(path)
  if (error || !data) throw error ?? new Error('No copy')
  return data.text()
}

/**
 * Open a row's copy as it went out: a kept page in a window of its own (framed, never run:
 * `sentCopyFrameHtml`), a kept file through a five-minute link. Call it inside the click. False when there is no copy or it could not open.
 */
export async function openSentCopy(row: Pick<SentCopy, 'copyPath' | 'copyType'>, label: string): Promise<boolean> {
  const door = sentCopyDoor(row)
  if (door === 'none' || !row.copyPath) return false
  if (door === 'page') return openHtmlWindowWhenReady(async () => sentCopyFrameHtml(await copyText(row.copyPath!), label))
  return openSentFile(row.copyPath)
}

/** Open a kept file the browser can show (a PDF) through a five-minute link; save one it cannot (a pay application workbook) from the app's own address (v2.4610). */
export async function openSentFile(path: string): Promise<boolean> {
  try {
    return await openOrSaveFromStorage(SENT_COPIES_BUCKET, path, fileNameOf(path, 'copy'))
  } catch {
    return false
  }
}

/**
 * Everything sent, newest first, for the Documents page: one group of papers or all of them,
 * narrowed by what was typed. Self-tests are left out. A read that fails throws its reason, so the
 * tab can say so and offer Retry (the Documents spike of 2026-11-01); before, a lost signal read
 * as *No copy is on file yet*.
 */
export async function readSentCopies(opts: { group: SentKindGroup | 'all'; typed: string; limit: number }): Promise<SentCopy[]> {
  const read = (cols: string) => {
    let q = table().select(cols).neq('kind', 'self_test')
    const group = sentKindGroupFilter(opts.group)
    if (group?.or) q = q.or(group.or)
    for (const pattern of group?.notLike ?? []) q = q.not('kind', 'like', pattern)
    const search = sentSearchFilter(opts.typed)
    if (search) q = q.or(search)
    return q.order('sent_at', { ascending: false }).limit(Math.max(1, Math.min(opts.limit, 1000)))
  }
  let { data, error } = await read(SENT_COLS)
  if (error && isUnknownColumn(error.code)) ({ data, error } = await read(SENT_COLS_BASE))
  if (error) throw error
  return ((data ?? []) as unknown[]).map(parseSentCopy).filter((r): r is SentCopy => !!r)
}

/**
 * The jobs and the bids a page of copies is about, by id, for the lines' about words (the Documents spike of
 * 2026-11-01): one read each over the ids on the page. Best effort: a read that fails leaves the map empty and the
 * list still draws.
 */
export async function loadSentCopyAbout(rows: ReadonlyArray<SentCopy>): Promise<SentCopyAboutMaps> {
  const jobIds = [...new Set(rows.flatMap((r) => r.jobIds ?? []))]
  const bidIds = [...new Set(rows.map((r) => r.bidId).filter((id): id is string => !!id))]
  const [jobs, bids] = await Promise.all([
    jobIds.length
      ? supabase
          .from('jobs_ledger')
          .select('id, hcp_number, click_number, job_name')
          .in('id', jobIds)
          .then((r) => (r.error ? [] : ((r.data ?? []) as SentCopyAboutJob[])))
      : Promise.resolve([] as SentCopyAboutJob[]),
    bidIds.length
      ? supabase
          .from('bids')
          .select('id, bid_number, project_name')
          .in('id', bidIds)
          .then((r) => (r.error ? [] : ((r.data ?? []) as SentCopyAboutBid[])))
      : Promise.resolve([] as SentCopyAboutBid[]),
  ])
  return { jobs: new Map(jobs.map((j) => [j.id, j])), bids: new Map(bids.map((b) => [b.id, b])) }
}

/** The same read for a caller that wants no rows on a failure. */
export async function loadSentCopies(opts: { group: SentKindGroup | 'all'; typed: string; limit: number }): Promise<SentCopy[]> {
  try {
    return await readSentCopies(opts)
  } catch {
    return []
  }
}
