/**
 * The reads behind a Contract library paper's own page (`paperHistory.ts` decides what the rows mean). Reads only:
 * the history is written by database triggers, and a copy by the roads that send one.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { ContractTextVersion } from './contractTextHistory'
import type { PaperCopySource } from './paperHistory'

export type PaperHistoryRead = {
  versions: ContractTextVersion[]
  /** `users.id` → name, for everyone a version names. */
  names: Map<string, string>
  copies: PaperCopySource[]
  /** Kept records of copies taken back or deleted. Empty until that read is added, with the table's push. */
  removed: PaperCopySource[]
}

const VERSION_COLUMNS = 'id, source_kind, source_key, name, body, body_format, version_date, change_kind, changed_at, changed_by'
const COPY_COLUMNS =
  'id, person_name, party_name, signer_name, document_name, status, sent_at, signed_at, signing_body_html, signing_body_format, applied_contract_template_document_id, company:gc_companies(name)'

type CopyRow = Omit<PaperCopySource, 'company_name'> & { company?: { name: string | null } | null }

const asCopy = ({ company, ...row }: CopyRow): PaperCopySource => ({ ...row, company_name: company?.name ?? null })

/**
 * One paper's versions and its copies. A copy is the paper's when it names the paper, or when it names none and has
 * the paper's name: most copies made before the pointer existed name none. Throws with the reason.
 */
export async function readPaperHistory(paper: { id: string; document_name: string }): Promise<PaperHistoryRead> {
  const [versions, named, byName] = await Promise.all([
    withSupabaseRetry(
      async () => supabase.from('contract_text_versions').select(VERSION_COLUMNS).eq('source_kind', 'contract_book').eq('source_key', paper.id).order('changed_at', { ascending: true }),
      'read the paper’s versions',
    ),
    withSupabaseRetry(
      async () => supabase.from('person_contract_documents').select(COPY_COLUMNS).eq('applied_contract_template_document_id', paper.id),
      'read the paper’s copies',
    ),
    withSupabaseRetry(
      async () => supabase.from('person_contract_documents').select(COPY_COLUMNS).is('applied_contract_template_document_id', null).eq('document_name', paper.document_name),
      'read the copies with the paper’s name',
    ),
  ])
  const v = (versions ?? []) as unknown as ContractTextVersion[]
  const ids = [...new Set(v.map((x) => x.changed_by).filter((id): id is string => !!id))]
  const names = new Map<string, string>()
  if (ids.length > 0) {
    try {
      const people = await withSupabaseRetry(async () => supabase.from('users').select('id, name').in('id', ids), 'read who saved each version')
      for (const p of (people ?? []) as Array<{ id: string; name: string | null }>) if ((p.name ?? '').trim()) names.set(p.id, (p.name ?? '').trim())
    } catch {
      /* the days stand without the names */
    }
  }
  const copies = [...((named ?? []) as unknown as CopyRow[]), ...((byName ?? []) as unknown as CopyRow[])].map(asCopy)
  return { versions: v, names, copies, removed: [] }
}
