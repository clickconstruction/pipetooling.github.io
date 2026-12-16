import { supabase } from '../supabase'
import { checkSupabaseError } from '../../utils/errorHandling'
import { fetchStagesHeaderStats } from '../jobs/fetchStagesHeaderStats'
import { answeredWithinHour, linesForPill, stripWindows, turns } from '../messages/weekStrip'
import { loadWeekStripLines } from '../messages/weekStripIo'
import { MY_NUMBER_PICK_PREFIX, type MyNumberKey, type MyNumberPickRow } from './myNumbers'
import { answeredReading, jobsWorkingReading, readyToBillReading, type MyNumberReading } from './myNumbersRead'
import { readBidsSent, readBuildingQuarters, readCrewInUse, readFieldContribution } from './myNumbersSpansIo'
import type { UserRole } from '../../types/userRole'

/**
 * My numbers (punch list #506), the reads. A person's picks come from the Dashboard's own picks table. Each number
 * comes from the read its page makes, through that page's own kernel, so a tile and its page count the same thing.
 * One read can feed two tiles: the Pipeline's header stats hold both *Ready to bill* and *Jobs working*.
 */

/** A person's picks: their rows of `user_dashboard_buttons` under `my_number:`. */
export async function loadMyNumberPicks(userId: string): Promise<MyNumberPickRow[]> {
  const result = await supabase.from('user_dashboard_buttons').select('button_key, visible').eq('user_id', userId).like('button_key', `${MY_NUMBER_PICK_PREFIX}%`)
  checkSupabaseError(result, 'read your numbers')
  return ((result.data ?? []) as Array<{ button_key: string; visible: boolean }>).map((r) => ({ button_key: r.button_key, visible: r.visible === true }))
}

/**
 * Saves a change to a person's picks: each row laid over its own key, the way Settings saves a Dashboard button.
 * The table lets a person write their own rows and no other's. A refusal or a lost signal throws with its reason.
 */
export async function saveMyNumberPicks(userId: string, write: ReadonlyArray<MyNumberPickRow>): Promise<void> {
  if (write.length === 0) return
  const result = await supabase
    .from('user_dashboard_buttons')
    .upsert(
      write.map((r) => ({ user_id: userId, button_key: r.button_key, visible: r.visible })),
      { onConflict: 'user_id,button_key' },
    )
  checkSupabaseError(result, 'save your numbers')
}

/** Whether the owner's account is on the pay approval list, which opens People's Hours to it (`usePeopleAccess`). */
export async function loadPayApproved(userId: string): Promise<boolean> {
  const result = await supabase.from('pay_approved_masters').select('master_id').eq('master_id', userId).limit(1)
  checkSupabaseError(result, 'read the pay approval list')
  return (result.data ?? []).length > 0
}

/** The read a number comes from. Two numbers with one source share one read. */
export type MyNumberSource = 'pipeline' | 'messages' | 'bids' | 'utilization' | 'bridge' | 'building'

export const MY_NUMBER_SOURCE: Record<MyNumberKey, MyNumberSource> = {
  'ready-to-bill': 'pipeline',
  'jobs-working': 'pipeline',
  'answered-within-hour': 'messages',
  'bids-sent': 'bids',
  'crew-in-use': 'utilization',
  'field-contribution': 'bridge',
  'milestones-made': 'building',
  'done-as-planned': 'building',
}

export type MyNumberSourceRead = Partial<Record<MyNumberKey, MyNumberReading>>

/** Who reads, and how: the viewer's own id and role, and their ZZ switch. */
export type MyNumberReadOptions = {
  /** The Pipeline's own rule (`useZzTestJobsHidden`), and the Bridge's: every role but a dev who shows them. */
  excludeZzTestJobs: boolean
  userId: string
  role: UserRole | null | undefined
  now?: Date
}

/**
 * One source, read as its page reads it. A refusal or a lost signal throws with its reason. The spans' reads are
 * `myNumbersSpansIo.ts`.
 */
export async function readMyNumberSource(source: MyNumberSource, opts: MyNumberReadOptions): Promise<MyNumberSourceRead> {
  if (source === 'bids') return { 'bids-sent': await readBidsSent({ userId: opts.userId, role: opts.role }) }
  if (source === 'utilization') return { 'crew-in-use': await readCrewInUse({ role: opts.role }) }
  if (source === 'bridge') return { 'field-contribution': await readFieldContribution({ userId: opts.userId, hideZzTestJobs: opts.excludeZzTestJobs }) }
  if (source === 'building') return readBuildingQuarters({ role: opts.role })
  const now = opts.now ?? new Date()
  if (source === 'pipeline') {
    const res = await fetchStagesHeaderStats(null, now, { excludeZzTestJobs: opts.excludeZzTestJobs })
    if (!res.ok) throw new Error(res.error)
    return {
      'ready-to-bill': readyToBillReading(res.stats.readyToBill),
      'jobs-working': jobsWorkingReading(res.stats.working, res.stats.waiting),
    }
  }
  const lines = await loadWeekStripLines(now)
  const ts = turns(linesForPill(lines, 'all'))
  const w = stripWindows(now)
  return { 'answered-within-hour': answeredReading(answeredWithinHour(ts, w.thisWeek), answeredWithinHour(ts, w.lastWeek)) }
}
