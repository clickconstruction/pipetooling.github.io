/**
 * The reads behind the Hours line (punch list #504, PR 3), and the read and the save of the Settings number.
 * The rules are `pressPlaceLine.ts` and `pressPlace.ts`.
 *
 * Every read here fails quiet: a read that cannot answer means no word is drawn, and the row reads as it did
 * before. Nothing here asks a service to place an address. A job with no saved point is not measured.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { APP_SETTINGS_KEY_OVERHEAD_OFFICE_JOB_LEDGER_ID_V1 } from '../appSettingsKeys'
import { parseOverheadOfficeJobLedgerId } from '../overheadOfficeJobRead'
import type { LatLng } from '../jobTravelEstimate'
import { batchGeocodeCacheKeys } from '../map/geocodeCacheBatches'
import { resolveOfficeAnchor } from '../officeAddressSettings'
import { OFF_LOT_MILES_DEFAULT, OFF_LOT_MILES_KEY, offLotMilesOf } from './pressPlace'
import type { PressLineSetup } from './pressPlaceLine'

/** The Settings number, or a quarter mile when it cannot be read. */
export async function readOffLotMiles(db: SupabaseClient = supabase): Promise<number> {
  const result = await db.from('app_settings').select('value_num').eq('key', OFF_LOT_MILES_KEY).maybeSingle()
  if (result.error) return OFF_LOT_MILES_DEFAULT
  return offLotMilesOf((result.data as { value_num?: unknown } | null)?.value_num ?? null)
}

/** Sets the number. A dev's write, by the table's own policy; anyone else is refused in the database's words. */
export async function saveOffLotMiles(miles: number, db: SupabaseClient = supabase): Promise<void> {
  const { error } = await db.from('app_settings').upsert({ key: OFF_LOT_MILES_KEY, value_num: miles }, { onConflict: 'key' })
  if (error) throw error
}

async function readOfficeJobId(db: SupabaseClient): Promise<string | null> {
  const result = await db.from('app_settings').select('value_text').eq('key', APP_SETTINGS_KEY_OVERHEAD_OFFICE_JOB_LEDGER_ID_V1).maybeSingle()
  if (result.error) return null
  return parseOverheadOfficeJobLedgerId((result.data as { value_text?: string | null } | null)?.value_text ?? null)
}

async function readOfficePoint(): Promise<LatLng | null> {
  try {
    const office = await resolveOfficeAnchor()
    // The map's default centre is not the office: only the office's own address is measured against.
    return office && office.source === 'office_address' ? { lat: office.lat, lng: office.lng } : null
  } catch {
    return null
  }
}

/** The number, the office job and the office's point, read together once for a screen of rows. */
export async function readPressLineSetup(db: SupabaseClient = supabase): Promise<PressLineSetup> {
  const [offLotMiles, officeJobId, officePoint] = await Promise.all([readOffLotMiles(db), readOfficeJobId(db), readOfficePoint()])
  return { offLotMiles, officeJobId, officePoint }
}

type PointRow = { address_normalized: string; lat: number | string | null; lng: number | string | null }

/** The saved point of each address key that has one. Batched, since the keys ride in the request line. */
export async function readJobPoints(keys: readonly string[], db: SupabaseClient = supabase): Promise<Map<string, LatLng>> {
  const out = new Map<string, LatLng>()
  if (keys.length === 0) return out
  const answers = await Promise.all(
    batchGeocodeCacheKeys([...keys]).map(async (batch) => {
      const result = await db.from('address_geocodes').select('address_normalized, lat, lng').in('address_normalized', batch).is('geocode_error', null)
      return result.error ? [] : ((result.data ?? []) as PointRow[])
    }),
  )
  for (const row of answers.flat()) {
    const lat = Number(row.lat)
    const lng = Number(row.lng)
    if (row.lat != null && row.lng != null && Number.isFinite(lat) && Number.isFinite(lng)) out.set(row.address_normalized, { lat, lng })
  }
  return out
}

/** The phone number of each person that has one on file, for the **Call** press on an amber line. */
export async function readPeoplePhones(userIds: readonly string[], db: SupabaseClient = supabase): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (userIds.length === 0) return out
  const result = await db.from('users').select('id, phone').in('id', [...userIds])
  if (result.error) return out
  for (const row of (result.data ?? []) as Array<{ id: string; phone: string | null }>) {
    const phone = (row.phone ?? '').trim()
    if (phone) out.set(row.id, phone)
  }
  return out
}

/** The reads as one seam, so a screen's smoke hands in its own. */
export type PressLineIo = {
  readSetup(): Promise<PressLineSetup>
  readJobPoints(keys: readonly string[]): Promise<Map<string, LatLng>>
  readPhones(userIds: readonly string[]): Promise<Map<string, string>>
}

export const supabasePressLineIo: PressLineIo = {
  readSetup: () => readPressLineSetup(),
  readJobPoints: (keys) => readJobPoints(keys),
  readPhones: (ids) => readPeoplePhones(ids),
}
