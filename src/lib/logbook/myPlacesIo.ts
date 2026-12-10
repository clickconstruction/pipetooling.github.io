/**
 * The reads behind *Where the app knows I was* (punch list #504, PR 4). A person reads their own clock sessions,
 * which the table's row policy already lets them see, and the saved point of each job they were clocked on.
 * Nothing here writes, and nothing asks a geocoder: a job with no saved point is simply not measured.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { LatLng } from '../jobTravelEstimate'
import { supabase } from '../supabase'
import { readJobPoints, readPressLineSetup } from '../clock/pressPlaceLineIo'
import type { PressLineSetup } from '../clock/pressPlaceLine'
import type { MyPlaceSession } from './myPlaces'

/** The columns the list reads: the presses' times and places, the answer, and the job's name and address. */
export const MY_PLACES_SELECT =
  'id, user_id, work_date, clocked_in_at, clocked_out_at, job_ledger_id, bid_id, clock_in_lat, clock_in_lng, clock_in_location_source, clock_in_accuracy_m, clock_in_away_answer, clock_out_lat, clock_out_lng, clock_out_location_source, travel_started_at, arrived_at, arrived_lat, arrived_lng, arrived_location_source, arrived_accuracy_m, jobs_ledger!clock_sessions_job_ledger_id_fkey(job_name, job_address), bids!clock_sessions_bid_id_fkey(project_name, address)'

/** The person's own sessions from a day on, newest first. A refusal throws: the section names its reason. */
export async function readOwnPressSessions(userId: string, fromYmd: string, db: SupabaseClient = supabase): Promise<MyPlaceSession[]> {
  const { data, error } = await db
    .from('clock_sessions')
    .select(MY_PLACES_SELECT)
    .eq('user_id', userId)
    .gte('work_date', fromYmd)
    .order('work_date', { ascending: false })
    .order('clocked_in_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as unknown as MyPlaceSession[]
}

/** The day of the person's first clock session, or null when there is none. Fails quiet: the button then stays. */
export async function readOwnFirstPressDay(userId: string, db: SupabaseClient = supabase): Promise<string | null> {
  try {
    const { data, error } = await db.from('clock_sessions').select('work_date').eq('user_id', userId).order('work_date', { ascending: true }).limit(1)
    if (error) return null
    const row = (data ?? [])[0] as { work_date?: string | null } | undefined
    return row?.work_date ?? null
  } catch {
    return null
  }
}

export type MyPlacesIo = {
  readSessions: (userId: string, fromYmd: string) => Promise<MyPlaceSession[]>
  readFirstDay: (userId: string) => Promise<string | null>
  readSetup: () => Promise<PressLineSetup>
  readJobPoints: (keys: readonly string[]) => Promise<Map<string, LatLng>>
}

export const supabaseMyPlacesIo: MyPlacesIo = {
  readSessions: (userId, fromYmd) => readOwnPressSessions(userId, fromYmd),
  readFirstDay: (userId) => readOwnFirstPressDay(userId),
  readSetup: () => readPressLineSetup(),
  readJobPoints: (keys) => readJobPoints(keys),
}
