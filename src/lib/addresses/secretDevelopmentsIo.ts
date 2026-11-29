/**
 * The developments whose secrecy is on (punch list #439), for the job form's question before a job leaves one. One
 * small read of `site_secrecy`, which the office and the estimator may read. A database with no such table answers
 * an empty set, as does a reader the table's policy turns away: the question is a help and never holds a save.
 */
import { supabase } from '../supabase'
import { secrecyNotThereYet } from './siteSecrecy'

export async function readSecretDevelopmentIds(): Promise<Set<string>> {
  const answer = (await supabase
    .from('site_secrecy' as never)
    .select('development_id')
    .is('turned_off_at', null)
    .not('development_id', 'is', null)
    .limit(500)) as unknown as { data: Array<{ development_id: string | null }> | null; error: unknown }
  if (answer.error) {
    if (secrecyNotThereYet(answer.error)) return new Set()
    throw answer.error
  }
  return new Set((answer.data ?? []).map((r) => r.development_id).filter((id): id is string => typeof id === 'string' && id.length > 0))
}
