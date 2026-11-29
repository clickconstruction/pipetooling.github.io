/**
 * The Contract library's papers of words, for **New form from a paper's words** (punch list #452): every entry that
 * has words of its own and is not already a form. A paper built from settings has no words of its own until it is
 * kept, so it is not here. The drawer is `paperToForm.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'

export type WordedPaper = { id: string; name: string; body: string; format: string | null }

export async function listWordedPapers(): Promise<WordedPaper[]> {
  const rows = await withSupabaseRetry(
    async () => supabase.from('contract_template_documents').select('id, document_name, book_body_html, book_body_format, form_template_id').is('form_template_id', null).order('document_name'),
    'read the Contract library',
  )
  return ((rows as unknown as Array<{ id: string; document_name: string | null; book_body_html: string | null; book_body_format: string | null }> | null) ?? [])
    .filter((r) => (r.book_body_html ?? '').trim() !== '')
    .map((r) => ({ id: r.id, name: r.document_name ?? '', body: r.book_body_html ?? '', format: r.book_body_format }))
}
