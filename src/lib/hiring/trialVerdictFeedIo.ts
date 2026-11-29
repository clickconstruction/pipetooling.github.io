import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { TrialVerdictFeedRow } from './trialVerdicts'

/**
 * The try-out feed's read and its role gate. Their home is here, under `src/lib`; the hook that reads the feed into
 * cards is `src/hooks/useTrialVerdictFeed.ts`, which reads a context and so cannot live in this layer
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`). The hook exports both again.
 */

/** Roles the Supervision rule can ever make a supervisor (src/lib/people/supervision.ts). */
const CAN_LEAD_ROLES = new Set(['master_technician', 'helpers', 'subcontractor'])

export function canEverLeadTrialHelper(role: string | null | undefined): boolean {
  return role != null && CAN_LEAD_ROLES.has(role)
}

/** Fetch once, outside React — the clock-out path asks right after the punch lands. */
export async function fetchTrialVerdictFeed(includeOpen: boolean): Promise<TrialVerdictFeedRow[]> {
  const data = await withSupabaseRetry(() => supabase.rpc('trial_helpers_i_led_today', { p_include_open: includeOpen }), 'trial_helpers_i_led_today')
  return Array.isArray(data) ? (data as unknown as TrialVerdictFeedRow[]) : []
}
