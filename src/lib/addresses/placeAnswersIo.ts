import type { PlaceAnswer } from './lookAlikes'
import { everyRow } from '../supabaseEveryRow'

/** Every kept answer. Throws with the reason. The job form's question reads it too (`useSameSpotOnFile`). */
export async function readAnswers(): Promise<PlaceAnswer[]> {
  const rows = await everyRow('address_place_answers', 'key_a, key_b, same, by_name, answered_at', 'key_a')
  const out: PlaceAnswer[] = []
  for (const r of rows) {
    if (typeof r.key_a !== 'string' || typeof r.key_b !== 'string' || typeof r.same !== 'boolean') continue
    out.push({ keyA: r.key_a, keyB: r.key_b, same: r.same, byName: typeof r.by_name === 'string' ? r.by_name : '', at: typeof r.answered_at === 'string' ? r.answered_at : '' })
  }
  return out
}
