/**
 * Materials on site, what is running low: the one Settings number (punch list #503, PR 2a). A part is low under this
 * many days left. One `app_settings` key holds it as a number, so it owes no table and no column. A dev writes it,
 * and every signed-in person reads it. With no row the number is seven (`lowDaysSetting`).
 */
import { APP_SETTINGS_KEY_MATERIALS_RUNNING_LOW_DAYS } from '../appSettingsKeys'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { lowDaysSetting } from './runningLow'

/** The number as kept, or seven when none is set. A failed read throws, and the caller keeps seven. */
export async function fetchRunningLowDays(): Promise<number> {
  const row = (await withSupabaseRetry(
    async () => supabase.from('app_settings').select('value_num').eq('key', APP_SETTINGS_KEY_MATERIALS_RUNNING_LOW_DAYS).maybeSingle(),
    'read the running low days',
  )) as { value_num: number | null } | null
  return lowDaysSetting(row?.value_num ?? null)
}

/** Keep the number. The table lets a dev write it and nobody else, so a refusal throws with its reason. */
export async function saveRunningLowDays(days: number): Promise<number> {
  const kept = lowDaysSetting(days)
  await withSupabaseRetry(
    async () => supabase.from('app_settings').upsert({ key: APP_SETTINGS_KEY_MATERIALS_RUNNING_LOW_DAYS, value_num: kept }, { onConflict: 'key' }),
    'keep the running low days',
  )
  return kept
}
