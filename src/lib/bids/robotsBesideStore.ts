/**
 * The one `app_settings` row behind *Beside me* (punch list #468, step 2): read once a page load and shared, so
 * the bid form, the robot's sheet and the Console's card ask the database once between them and never again as
 * a tab is opened. The parsing and the rules are `robotWay.ts`; this file is the read, the save and the cache.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { APP_SETTINGS_KEY_ROBOTS_BESIDE_V1 } from '../appSettingsKeys'
import { parseRobotsBeside, ROBOTS_BESIDE_DEFAULTS, serializeRobotsBeside, type RobotsBesideSettings } from './robotWay'

let cached: RobotsBesideSettings | null = null
let inFlight: Promise<RobotsBesideSettings> | null = null
const listeners = new Set<(s: RobotsBesideSettings) => void>()

/** The settings as last read, or the defaults before the first read lands. */
export function robotsBesideNow(): RobotsBesideSettings {
  return cached ?? ROBOTS_BESIDE_DEFAULTS
}

export function robotsBesideLoaded(): boolean {
  return cached != null
}

/** Hear every change: the first read, a save, a reload. Returns the unsubscribe. */
export function onRobotsBeside(listener: (s: RobotsBesideSettings) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function publish(next: RobotsBesideSettings): RobotsBesideSettings {
  cached = next
  for (const l of listeners) l(next)
  return next
}

/** One read a page load: a second caller rides the first one's request. A failed read keeps the defaults and may be tried again. */
export function loadRobotsBeside(force = false): Promise<RobotsBesideSettings> {
  if (cached && !force) return Promise.resolve(cached)
  if (inFlight) return inFlight
  inFlight = (async () => {
    try {
      const { data, error } = await supabase.from('app_settings').select('value_text').eq('key', APP_SETTINGS_KEY_ROBOTS_BESIDE_V1).maybeSingle()
      if (error) return robotsBesideNow()
      return publish(parseRobotsBeside((data as { value_text?: string | null } | null)?.value_text ?? null))
    } catch {
      return robotsBesideNow()
    } finally {
      inFlight = null
    }
  })()
  return inFlight
}

/** A dev's save. An upsert, since the row is made by the first save and the table's dev policy covers both. */
export async function saveRobotsBeside(next: RobotsBesideSettings): Promise<RobotsBesideSettings> {
  const value_text = serializeRobotsBeside(next)
  await withSupabaseRetry(
    async () => supabase.from('app_settings').upsert({ key: APP_SETTINGS_KEY_ROBOTS_BESIDE_V1, value_text }, { onConflict: 'key' }).select('key'),
    'save who is offered Beside me',
  )
  return publish(parseRobotsBeside(value_text))
}

/** Tests only: forget what was read. */
export function resetRobotsBesideForTest(): void {
  cached = null
  inFlight = null
  listeners.clear()
}
