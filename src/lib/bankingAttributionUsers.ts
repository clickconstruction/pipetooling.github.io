/**
 * What a hook reads of `components/jobs/PartsUnattributedMercuryListModal.tsx`, at home under `src/lib` so the hook reads no component
 * (punch list #434). That file exports it again.
 */
import { withSupabaseRetry } from '../utils/errorHandling'
import type { SearchableSelectOption } from './searchableSelectOptions'
import { supabase } from './supabase'

export async function loadUsersOptionsForBankingAttribution(): Promise<SearchableSelectOption[]> {
  const data = await withSupabaseRetry(
    () => supabase.rpc('list_users_for_banking_attribution'),
    'list users banking attribution',
  )
  const rowsU = (data ?? []) as { id: string; name: string }[]
  return rowsU.map((p) => ({ value: p.id, label: p.name }))
}
