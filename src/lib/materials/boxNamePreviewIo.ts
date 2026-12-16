import { supabase } from '../supabase'
import { SUPABASE_IN_CHUNK_SIZE, SUPABASE_PAGE_SIZE } from '../supabasePaging'
import { withSupabaseRetry, type SupabaseClientResult } from '../../utils/errorHandling'
import { isImpersonationSessionActive } from '../impersonationSession'
import { parseBoxName } from './boxName'
import { previewBoxNames, type PreviewBox } from './boxNamePreview'
import { CONTAINER_KINDS, type ContainerKind } from './onSite'
import { outbox } from '../offline/outboxState'
import { onSiteSender, pendingOnSitePresses } from './onSiteSend'

const incomplete = 'Could not verify every job, box and reserved sticker on this site. Read the site again.'
const changed = 'The site changed while it was being read. Read it again before comparing names.'

function requireFull(ok: unknown, message = incomplete): asserts ok {
  if (!ok) throw new Error(message)
}

type Page<T> = PromiseLike<SupabaseClientResult<T[]> & { count: number | null }>

/** A short page alone cannot prove completeness. Require a stable exact count and unique, ordered IDs. */
async function all<T extends { id: string }>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = []
  let total: number | undefined
  do {
    const from = rows.length
    const { data, count } = await withSupabaseRetry(async () => {
      const response = await page(from, from + SUPABASE_PAGE_SIZE - 1)
      return { ...response, data: { data: response.data, count: response.count } }
    }, 'read site preview')
    requireFull(count !== null && Number.isSafeInteger(count) && count >= 0 && Array.isArray(data))
    requireFull(total === undefined || total === count, changed)
    total = count
    requireFull(data.length === Math.min(SUPABASE_PAGE_SIZE, total - from))
    for (const row of data) {
      requireFull(typeof row.id === 'string' && row.id && (!rows.length || rows[rows.length - 1]!.id < row.id))
      rows.push(row)
    }
  } while (rows.length < total)
  return rows
}

async function byIds<T extends { id: string }>(ids: string[], page: (chunk: string[], from: number, to: number) => Page<T>) {
  const rows: T[] = []
  for (let i = 0; i < ids.length; i += SUPABASE_IN_CHUNK_SIZE) {
    const chunk = ids.slice(i, i + SUPABASE_IN_CHUNK_SIZE)
    rows.push(...await all((from, to) => page(chunk, from, to)))
  }
  requireFull(new Set(rows.map(row => row.id)).size === rows.length)
  return rows
}

// Counts are RLS-filtered. Only the office's unrestricted jobs_ledger policy covers the entire
// development. Read the server's verdict too, including the account fences, on both sides of the read.
async function verifyOffice() {
  requireFull(!isImpersonationSessionActive())
  const [office, twin, archived, training] = await Promise.all([
    withSupabaseRetry(() => supabase.rpc('is_office_staff'), 'check office access'),
    withSupabaseRetry(() => supabase.rpc('is_digital_twin'), 'check account access'),
    withSupabaseRetry(() => supabase.rpc('caller_is_archived'), 'check active access'),
    withSupabaseRetry(() => supabase.rpc('is_read_only'), 'check training access'),
  ])
  requireFull(office === true && twin === false && archived === false && training === false, 'Full office access is needed to check every job on this site.')
}

async function readSite(jobId: string) {
  const anchor = await withSupabaseRetry<{ id: string; development_id: string | null } | null>(
    () => supabase.from('jobs_ledger').select('id, development_id').eq('id', jobId).single(), 'read job site',
  )
  requireFull(anchor?.id === jobId)
  const site = anchor.development_id
  requireFull(site === null || (typeof site === 'string' && site.trim()))
  const jobs = await all((from, to) => {
    const query = supabase.from('jobs_ledger').select('id, development_id, job_name, click_number, hcp_number', { count: 'exact' })
    return (site === null ? query.eq('id', jobId) : query.eq('development_id', site)).order('id').range(from, to)
  })
  const ids = jobs.map(j => j.id)
  requireFull(ids.includes(jobId) && jobs.every(j => j.development_id === site) && (site !== null || ids.length === 1), changed)
  const [rows, runs] = await Promise.all([
    byIds(ids, (chunk, from, to) => supabase.from('job_containers')
      .select('id, job_id, label, kind, description, created_at, retired_at', { count: 'exact' })
      .in('job_id', chunk).order('id').range(from, to)),
    byIds(ids, (chunk, from, to) => supabase.from('sticker_runs').select('id, job_id', { count: 'exact' })
      .in('job_id', chunk).not('names', 'is', null).order('id').range(from, to)),
  ])
  const boxes: PreviewBox[] = rows.map(r => {
    requireFull(ids.includes(r.job_id) && typeof r.label === 'string' && r.label.trim() && CONTAINER_KINDS.some(k => k === r.kind))
    requireFull((r.description === null || typeof r.description === 'string') && Number.isFinite(Date.parse(r.created_at))
      && (r.retired_at === null || Number.isFinite(Date.parse(r.retired_at))))
    return { id: r.id, jobId: r.job_id, label: r.label, kind: r.kind as ContainerKind, said: r.description ?? '', createdAt: r.created_at, retiredAt: r.retired_at }
  })
  requireFull(runs.every(run => run.job_id && ids.includes(run.job_id)))
  const runIds = runs.map(run => run.id)
  const stickers = await byIds(runIds, (chunk, from, to) => supabase.from('box_stickers')
    .select('id, run_id, box_name', { count: 'exact' }).in('run_id', chunk)
    .is('container_id', null).is('lost_at', null).order('id').range(from, to))
  const names = stickers.map(row => {
    requireFull(runIds.includes(row.run_id) && row.box_name && parseBoxName(row.box_name))
    return row.box_name
  })
  return { site, jobs, boxes, names }
}

export async function readBoxNamePreview(jobId: string, knownSites: ReadonlyMap<string, string | null>, current: readonly PreviewBox[]) {
  await verifyOffice()
  const first = await readSite(jobId)
  // The desk can disprove coverage, never establish it. Missing metadata is not a standalone job.
  const onSite = new Set(first.jobs.map(job => job.id))
  for (const [id, site] of knownSites) {
    if (onSite.has(id)) requireFull(first.site === site, changed)
    if (site && site === first.site) requireFull(onSite.has(id), incomplete)
  }
  const next = await readSite(jobId)
  requireFull(JSON.stringify(first) === JSON.stringify(next), changed)
  await verifyOffice()
  const { jobs, boxes, names } = next
  requireFull(!jobs.some(job => pendingOnSitePresses(job.id, onSiteSender(), outbox).length),
    'Some changes on this site are still waiting to sync. Check again after they finish.')
  const local = new Map(current.map(box => [box.id, box]))
  const own = boxes.filter(box => box.jobId === jobId)
  requireFull(own.length === current.length && own.every(box => {
    const cached = local.get(box.id)
    return cached?.jobId === jobId && cached.label === box.label && cached.kind === box.kind
      && (cached.said ?? '') === box.said && cached.retiredAt === box.retiredAt && cached.createdAt === box.createdAt
  }), 'The job on screen differs from the saved boxes. Reload this job before comparing names.')
  return { jobs, rows: previewBoxNames(boxes, names) }
}

export type NamePreview = Awaited<ReturnType<typeof readBoxNamePreview>>
