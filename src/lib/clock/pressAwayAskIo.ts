/**
 * The reads and the one save behind the clock-in question (punch list #504, PR 2). The rules are `pressAwayAsk.ts`.
 *
 * Every read fails quiet: a read that cannot answer means nobody is asked, and the clock in stands as saved. Until
 * the migration that adds `clock_in_away_answer` is pushed the session read is refused, so nobody is asked then
 * either.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { APP_SETTINGS_KEY_OVERHEAD_OFFICE_JOB_LEDGER_ID_V1 } from '../appSettingsKeys'
import { parseOverheadOfficeJobLedgerId } from '../overheadOfficeJobRead'
import type { LatLng } from '../jobTravelEstimate'
import { normalizeAddressForGeocodeKey } from '../map/normalizeAddressForGeocode'
import { resolveOfficeAnchor } from '../officeAddressSettings'
import { checkSupabaseError } from '../../utils/errorHandling'
import { OFF_LOT_MILES_DEFAULT, OFF_LOT_MILES_KEY, offLotMilesOf } from './pressPlace'
import { pressAwayAnswerOf, type ClockInAskFacts, type PressAwayAnswer } from './pressAwayAsk'

export type PressAwayAskIo = {
  /** The Settings number, or a quarter mile when it cannot be read. */
  loadOffLotMiles(): Promise<number>
  /** The session's own facts, or null when they cannot be read. */
  loadFacts(sessionId: string): Promise<ClockInAskFacts | null>
  saveAnswer(sessionId: string, answer: PressAwayAnswer): Promise<void>
}

type SessionRow = {
  clocked_out_at: string | null
  job_ledger_id: string | null
  bid_id: string | null
  clock_in_away_answer: string | null
  jobs_ledger: { job_address: string | null } | null
  bids: { address: string | null } | null
}

const SESSION_SELECT =
  'clocked_out_at, job_ledger_id, bid_id, clock_in_away_answer, jobs_ledger!clock_sessions_job_ledger_id_fkey(job_address), bids!clock_sessions_bid_id_fkey(address)'

export function supabasePressAwayAskIo(db: SupabaseClient = supabase): PressAwayAskIo {
  const pointOfAddress = async (address: string | null | undefined): Promise<LatLng | null> => {
    const key = normalizeAddressForGeocodeKey(address ?? '')
    if (key.length < 3) return null
    const result = await db.from('address_geocodes').select('lat, lng').eq('address_normalized', key).is('geocode_error', null).limit(1).maybeSingle()
    if (result.error) return null
    const row = result.data as { lat: number; lng: number } | null
    return row && Number.isFinite(Number(row.lat)) && Number.isFinite(Number(row.lng)) ? { lat: Number(row.lat), lng: Number(row.lng) } : null
  }
  const officeJobId = async (): Promise<string | null> => {
    const result = await db.from('app_settings').select('value_text').eq('key', APP_SETTINGS_KEY_OVERHEAD_OFFICE_JOB_LEDGER_ID_V1).maybeSingle()
    if (result.error) return null
    return parseOverheadOfficeJobLedgerId((result.data as { value_text?: string | null } | null)?.value_text ?? null)
  }
  return {
    async loadOffLotMiles() {
      const result = await db.from('app_settings').select('value_num').eq('key', OFF_LOT_MILES_KEY).maybeSingle()
      if (result.error) return OFF_LOT_MILES_DEFAULT
      return offLotMilesOf((result.data as { value_num?: unknown } | null)?.value_num ?? null)
    },
    async loadFacts(sessionId) {
      const result = await db.from('clock_sessions').select(SESSION_SELECT).eq('id', sessionId).maybeSingle()
      if (result.error || !result.data) return null
      const row = result.data as unknown as SessionRow
      const facts = { open: row.clocked_out_at == null, answered: pressAwayAnswerOf(row.clock_in_away_answer) != null }
      try {
        if (row.job_ledger_id) {
          // The office job is measured against the office, not against whatever address its ledger row carries.
          if ((await officeJobId()) === row.job_ledger_id) {
            const office = await resolveOfficeAnchor()
            return { ...facts, jobPoint: office && office.source === 'office_address' ? { lat: office.lat, lng: office.lng } : null }
          }
          return { ...facts, jobPoint: await pointOfAddress(row.jobs_ledger?.job_address) }
        }
        if (row.bid_id) return { ...facts, jobPoint: await pointOfAddress(row.bids?.address) }
      } catch {
        /* no point: nothing is measured */
      }
      return { ...facts, jobPoint: null }
    },
    async saveAnswer(sessionId, answer) {
      // The column joins the generated types with the types PR.
      const result = await db.from('clock_sessions').update({ clock_in_away_answer: answer } as never).eq('id', sessionId).select('id')
      checkSupabaseError(result, 'save where you are')
      if (!result.data || (result.data as unknown[]).length === 0) throw new Error('This clock in could not be found.')
    },
  }
}
