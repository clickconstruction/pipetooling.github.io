import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchCallerIpGeoForMaps } from './ipGeolocationMaps'

export type ClockPunchLocationSource = 'gps' | 'ip'

/** `accuracyMeters` is the phone's own error for the place, when it said one (punch list #504). A guessed place has none. */
export type ClockPunchCoordinates = { lat: number; lng: number; source: ClockPunchLocationSource; accuracyMeters?: number | null }

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 3500,
  maximumAge: 60000,
}

/**
 * The phone's best place, for a press that is held against the job (punch list #504): a fresh fix, and longer to
 * wait for it. The press is already saved when this is asked, so the wait holds nobody.
 */
const BEST_GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 15000,
}

function readPhonePlace(options: PositionOptions): Promise<ClockPunchCoordinates | null> {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  }).then(
    (pos) => {
      const lat = pos.coords.latitude
      const lng = pos.coords.longitude
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
      const accuracy = pos.coords.accuracy
      return { lat, lng, source: 'gps' as const, accuracyMeters: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null }
    },
    () => null,
  )
}

/**
 * Prefer device GPS; on failure or denial, approximate lat/lng via geo-IP (caller IP on Edge). With `best` the
 * phone is asked for its best place first, and for a quick one when that does not come.
 */
export async function resolveClockPunchCoordinates(supabase: SupabaseClient, opts: { best?: boolean } = {}): Promise<ClockPunchCoordinates | null> {
  if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
    const best = opts.best ? await readPhonePlace(BEST_GEO_OPTIONS) : null
    const place = best ?? (await readPhonePlace(GEO_OPTIONS))
    if (place) return place
  }
  try {
    const { lat, lng } = await fetchCallerIpGeoForMaps(supabase)
    return { lat, lng, source: 'ip' }
  } catch {
    return null
  }
}
