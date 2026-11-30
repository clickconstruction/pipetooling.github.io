/**
 * The reads behind a Contract library paper's own page (`paperHistory.ts` decides what the rows mean). Reads only:
 * the history is written by database triggers, and a copy by the roads that send one.
 */
import { supabase } from '../supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import type { ContractTextVersion } from './contractTextHistory'
import type { PaperCopySource } from './paperHistory'

export type PaperHistoryRead = {
  versions: ContractTextVersion[]
  /** `users.id` → name, for everyone a version names. */
  names: Map<string, string>
  copies: PaperCopySource[]
  /** Kept records of copies that were out and were then taken back or deleted (v2.8981). */
  removed: PaperCopySource[]
  /** Why the kept records did not read, when they did not. The page then says so and shows the rest. */
  removedFailure: string | null
}

const VERSION_COLUMNS = 'id, source_kind, source_key, name, body, body_format, version_date, change_kind, changed_at, changed_by'
const COPY_COLUMNS =
  'id, person_name, party_name, signer_name, document_name, status, sent_at, signed_at, signing_body_html, signing_body_format, applied_contract_template_document_id, applied_text_version_id, company:gc_companies(name)'
/** A kept record holds its company as a plain id, with no key to join on: the names are read after. */
const REMOVED_COLUMNS =
  'id, person_name, party_name, signer_name, company_id, document_name, status, sent_at, signed_at, signing_body_html, signing_body_format, applied_contract_template_document_id, applied_text_version_id, removed_at'

type CopyRow = Omit<PaperCopySource, 'company_name'> & { company?: { name: string | null } | null }

const asCopy = ({ company, ...row }: CopyRow): PaperCopySource => ({ ...row, company_name: company?.name ?? null })

type RemovedRow = Omit<PaperCopySource, 'company_name'> & { company_id?: string | null }

/**
 * The kept records of one paper's removed copies, found as its standing copies are: by the paper's id, or by its name
 * when the record names none. Throws with the reason.
 */
async function readRemovedCopies(paper: { id: string; document_name: string }): Promise<PaperCopySource[]> {
  const [named, byName] = await Promise.all([
    withSupabaseRetry(
      async () => supabase.from('person_contract_documents_removed' as never).select(REMOVED_COLUMNS).eq('applied_contract_template_document_id', paper.id),
      'read the paper’s removed copies',
    ),
    withSupabaseRetry(
      async () => supabase.from('person_contract_documents_removed' as never).select(REMOVED_COLUMNS).is('applied_contract_template_document_id', null).eq('document_name', paper.document_name),
      'read the removed copies with the paper’s name',
    ),
  ])
  const rows = [...((named ?? []) as unknown as RemovedRow[]), ...((byName ?? []) as unknown as RemovedRow[])]
  const companyIds = [...new Set(rows.map((r) => r.company_id).filter((id): id is string => !!id))]
  const companies = new Map<string, string>()
  if (companyIds.length > 0) {
    try {
      const found = await withSupabaseRetry(async () => supabase.from('gc_companies').select('id, name').in('id', companyIds), 'read the removed copies’ companies')
      for (const c of (found ?? []) as Array<{ id: string; name: string | null }>) if ((c.name ?? '').trim()) companies.set(c.id, (c.name ?? '').trim())
    } catch {
      /* a company's copy then reads as an outside company's */
    }
  }
  return rows.map(({ company_id, ...row }) => ({ ...row, company_name: company_id ? (companies.get(company_id) ?? null) : null }))
}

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
  // The kept records are a second table with a narrower read. One that does not read never hides the copies that stand.
  let removed: PaperCopySource[] = []
  let removedFailure: string | null = null
  try {
    removed = await readRemovedCopies(paper)
  } catch (e) {
    removedFailure = formatErrorMessage(e, 'The copies taken back or deleted did not read.')
  }
  return { versions: v, names, copies, removed, removedFailure }
}
