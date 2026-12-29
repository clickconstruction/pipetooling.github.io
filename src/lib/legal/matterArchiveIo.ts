import type { SupabaseClient } from '@supabase/supabase-js'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { supabase } from '../supabase'
import { preservationStage, pageSize, threadKey, type ArchiveItem, type ArchivePage, type ArchiveScope } from './matterArchive'

type ArchiveWrite = 'matter_sources' | 'evidence_import'
type ArchiveAction = 'archive_sources' | 'get_matter_communications' | 'read_evidence_page' | `plan_${ArchiveWrite}` | `apply_${ArchiveWrite}`
type Fields = Record<string, unknown>
const unavailable = () => new Error('Restricted archive unavailable')

// Same signed-in client as Legal Desk. Never route a failure to job messages or firm documents.
// An interrupted apply is ambiguous. Re-read before allowing another plan instead of replaying it.
async function invoke(matter_id: string, action: ArchiveAction, input: Fields = {}) {
  const result = await withSupabaseRetry<unknown>(
    () => (supabase as unknown as SupabaseClient).rpc('matter_archive', { p_action: action, p_input: { ...input, matter_id } }),
    'read restricted archive',
    { maxRetries: action.startsWith('apply_') ? 0 : 2 },
  )
  if (
    !result ||
    typeof result !== 'object' ||
    Array.isArray(result) ||
    ('error' in result && result.error) ||
    ('ok' in result && result.ok === false)
  )
    throw unavailable()
  const fields = result as Fields
  if (action !== 'read_evidence_page' && fields.matter_id !== matter_id) throw unavailable()
  if (action.startsWith('plan_') || action.startsWith('apply_')) {
    if (
      fields.audience !== 'matter_owner_only' ||
      fields.job_visible !== false ||
      fields.notifications !== false ||
      fields.source_writes !== false ||
      fields.released_to_firm !== false ||
      fields.applied !== action.startsWith('apply_')
    )
      throw unavailable()
  }
  return fields
}

function scopeOf(result: Fields): ArchiveScope {
  const { sources, job_ids } = result
  if (!Array.isArray(sources) || !Array.isArray(job_ids) || [...sources, ...job_ids].some((s) => typeof s !== 'string')) throw unavailable()
  return { sources, job_ids }
}

export async function archiveScope(matter: string, job?: string) {
  const scope = scopeOf(await invoke(matter, 'archive_sources'))
  if (job && !scope.job_ids.includes(job)) throw unavailable()
  return scope
}

export async function archiveSearch(matter: string, query: Fields): Promise<ArchivePage> {
  const result = await invoke(matter, 'get_matter_communications', query)
  const scope = scopeOf(result)
  const { items, total, coverage } = result
  if (!Array.isArray(items) || typeof total !== 'number' || !Number.isSafeInteger(total) || total < items.length) throw unavailable()
  for (const row of items) {
    if (
      !row?.id ||
      !scope.sources.includes(row.source) ||
      !scope.job_ids.includes(row.job_id) ||
      (query.job_id && row.job_id !== query.job_id) ||
      (query.id && row.id !== query.id)
    )
      throw unavailable()
  }
  return { ...scope, items, total, coverage }
}

export async function archiveDetail(matter: string, row: ArchiveItem) {
  const { items } = await archiveSearch(matter, { id: row.id, job_id: row.job_id })
  const detail = items[0]
  if (!detail || detail.source !== row.source || detail.source_id !== row.source_id || (row.digest && detail.digest !== row.digest))
    throw unavailable()
  return { ...detail, page_hits: row.page_hits }
}

// The search API has no thread predicate. Scan only the selected job, without the original
// keyword/date filters, and never call a partial or drifting scan a whole thread.
export async function archiveThread(matter: string, row: ArchiveItem) {
  if (!row.thread_id) return [row]
  const seen = new Set<string>()
  const thread: ArchiveItem[] = []
  let total: number | undefined
  do {
    const page = await archiveSearch(matter, { job_id: row.job_id, view: 'all', limit: pageSize, offset: seen.size })
    if (!page.items.length || (total !== undefined && total !== page.total)) throw unavailable()
    total = page.total
    for (const item of page.items) {
      if (seen.has(item.id)) throw unavailable()
      seen.add(item.id)
      if (threadKey(item) === threadKey(row)) thread.push(item)
    }
  } while (seen.size < total)
  if (seen.size !== total || !thread.some((item) => item.id === row.id)) throw unavailable()
  return thread.sort((a, b) => Date.parse(a.sent_at) - Date.parse(b.sent_at))
}

export function readArchivePage(matter: string, id: string, part_id: string, page: number) {
  return invoke(matter, 'read_evidence_page', { id, part_id, page })
}

export async function archivePlan(matter: string, kind: ArchiveWrite, input: Fields) {
  const { plan_hash, ...preview } = await invoke(matter, `plan_${kind}`, input)
  if (typeof plan_hash !== 'string' || !plan_hash.trim()) throw unavailable()
  const ids = kind === 'evidence_import' && Array.isArray(input.selections) ? input.selections.map((s) => s.id) : null
  if (ids && (JSON.stringify(ids) !== JSON.stringify(preview.item_ids) || preview.requested !== ids.length)) throw unavailable()
  async function apply() {
    const saved = await invoke(matter, `apply_${kind}`, { ...input, plan_hash })
    if (saved.plan_hash !== plan_hash) throw unavailable()
    if (
      ids &&
      (saved.promoted !== preview.new ||
        JSON.stringify(saved.item_ids) !== JSON.stringify(ids) ||
        !Array.isArray(saved.evidence_ids) ||
        saved.evidence_ids.length !== ids.length)
    )
      throw unavailable()
    if (!ids && JSON.stringify(saved.sources) !== JSON.stringify(preview.sources)) throw unavailable()
    return saved
  }
  return { kind, preview, apply }
}

// UI intake can initialize one empty private archive. It cannot extend an
// existing scope or accept an old deployment's move-to-in-house preview.
export async function planPreservation(owner: string, payer: string, job: string, matter?: { id: string; stage: string }) {
  const input = { job_id: job, ...(matter ? { matter_id: matter.id } : {}) }
  const stage = matter?.stage ?? 'review'
  if (!preservationStage(stage)) throw unavailable()
  async function run(hash?: string) {
    const applying = hash !== undefined
    const result = await withSupabaseRetry<unknown>(
      () => (supabase as unknown as SupabaseClient).rpc('matter_scope', {
        p_action: applying ? 'apply_matter_intake' : 'plan_matter_intake',
        p_input: applying ? { ...input, plan_hash: hash } : input,
      }),
      'set up restricted preservation',
      { maxRetries: applying ? 0 : 2 },
    )
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw unavailable()
    const r = result as Fields
    if (r.error || r.action !== 'matter_intake' || r.applied !== applying ||
        r.matter_effect !== (matter ? 'reuse_unchanged' : 'create_review') ||
        r.private_archive_only !== true || r.owner_id !== owner || r.owner_grant !== true ||
        r.notifications !== false || r.job_visible !== false || r.released_to_firm !== false ||
        r.payer_key !== payer || r.job_id !== job || r.result_stage !== stage ||
        r.stage !== (applying ? stage : matter?.stage ?? null) ||
        (!applying && r.matter_id !== (matter?.id ?? null)) ||
        (applying && (r.ok !== true || typeof r.matter_id !== 'string' || !r.matter_id ||
          (matter && r.matter_id !== matter.id) || r.plan_hash !== hash)) ||
        !Array.isArray(r.sources_added) || r.sources_added.length ||
        !Array.isArray(r.job_ids) || r.job_ids.length !== 1 || r.job_ids[0] !== job ||
        typeof r.plan_hash !== 'string' || !/^[a-f0-9]{64}$/.test(r.plan_hash) ||
        typeof r.payer_name !== 'string' || !r.payer_name.trim()) throw unavailable()
    return { hash: r.plan_hash, payerName: r.payer_name }
  }
  const preview = await run()
  return { payerName: preview.payerName, stage, apply: async () => { await run(preview.hash) } }
}
