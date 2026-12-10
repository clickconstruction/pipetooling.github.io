import type { SupabaseClient } from '@supabase/supabase-js'
import { withSupabaseRetry } from '../utils/errorHandling'
import { resolveClockPunchCoordinates, type ClockPunchCoordinates } from './resolveClockPunchCoordinates'
import { publishClockInPlace } from './clock/clockInPlaceBus'
import { accuracyMetersOf } from './clock/pressAwayAsk'
import { isNotThereYetError } from './gcWordAskIo'

/**
 * A place with the phone's own error beside it (punch list #504). Until the migration that adds the accuracy column
 * is pushed the database refuses the column's name, and the place is then saved as it always was, without it.
 */
async function updatePlace(supabase: SupabaseClient, sessionId: string, place: Record<string, unknown>, accuracy: Record<string, number | null>) {
  // The accuracy columns join the generated types with the types PR.
  const withAccuracy = await supabase.from('clock_sessions').update({ ...place, ...accuracy } as never).eq('id', sessionId)
  if (withAccuracy.error && isNotThereYetError(withAccuracy.error)) return supabase.from('clock_sessions').update(place as never).eq('id', sessionId)
  return withAccuracy
}

/** Says the saved clock-in place to the one question that may follow it (`ClockInAwayAsk`). */
function sayClockInPlace(sessionId: string, punch: ClockPunchCoordinates): void {
  publishClockInPlace({ sessionId, lat: punch.lat, lng: punch.lng, source: punch.source, accuracyMeters: accuracyMetersOf(punch.accuracyMeters) })
}

export function scheduleClockInLocationPatch(supabase: SupabaseClient, sessionId: string): void {
  void patchClockInLocation(supabase, sessionId)
}

async function patchClockInLocation(supabase: SupabaseClient, sessionId: string): Promise<void> {
  const punch = await resolveClockPunchCoordinates(supabase, { best: true })
  if (!punch) return
  try {
    await withSupabaseRetry(
      async () =>
        updatePlace(
          supabase,
          sessionId,
          {
            clock_in_lat: punch.lat,
            clock_in_lng: punch.lng,
            clock_in_location_source: punch.source,
          },
          { clock_in_accuracy_m: accuracyMetersOf(punch.accuracyMeters) },
        ),
      'patch clock in location',
    )
    sayClockInPlace(sessionId, punch)
  } catch {
    /* non-fatal: row already saved without coordinates */
  }
}

export function scheduleClockOutLocationPatch(supabase: SupabaseClient, sessionId: string): void {
  void patchClockOutLocation(supabase, sessionId)
}

async function patchClockOutLocation(supabase: SupabaseClient, sessionId: string): Promise<void> {
  const punch = await resolveClockPunchCoordinates(supabase)
  if (!punch) return
  try {
    await withSupabaseRetry(
      async () =>
        supabase
          .from('clock_sessions')
          .update({
            clock_out_lat: punch.lat,
            clock_out_lng: punch.lng,
            clock_out_location_source: punch.source,
          })
          .eq('id', sessionId),
      'patch clock out location',
    )
  } catch {
    /* non-fatal */
  }
}

export function scheduleUpdateFocusLocationPatches(
  supabase: SupabaseClient,
  closedSessionId: string,
  newSessionId: string,
): void {
  void patchUpdateFocusLocations(supabase, closedSessionId, newSessionId)
}

async function patchUpdateFocusLocations(
  supabase: SupabaseClient,
  closedSessionId: string,
  newSessionId: string,
): Promise<void> {
  const punch = await resolveClockPunchCoordinates(supabase, { best: true })
  if (!punch) return
  try {
    await Promise.all([
      withSupabaseRetry(
        async () =>
          supabase
            .from('clock_sessions')
            .update({
              clock_out_lat: punch.lat,
              clock_out_lng: punch.lng,
              clock_out_location_source: punch.source,
            })
            .eq('id', closedSessionId),
        'patch update focus clock out location',
      ),
      withSupabaseRetry(
        async () =>
          updatePlace(
            supabase,
            newSessionId,
            {
              clock_in_lat: punch.lat,
              clock_in_lng: punch.lng,
              clock_in_location_source: punch.source,
            },
            { clock_in_accuracy_m: accuracyMetersOf(punch.accuracyMeters) },
          ),
        'patch update focus clock in location',
      ),
    ])
    sayClockInPlace(newSessionId, punch)
  } catch {
    /* non-fatal */
  }
}

/** Job Mode's I'm here (v2.5573): the phone's point at the arrival, on the session's `arrived_*` columns, after the stamp. */
export function scheduleArrivedLocationPatch(supabase: SupabaseClient, sessionId: string): void {
  void patchArrivedLocation(supabase, sessionId)
}

async function patchArrivedLocation(supabase: SupabaseClient, sessionId: string): Promise<void> {
  const punch = await resolveClockPunchCoordinates(supabase, { best: true })
  if (!punch) return
  try {
    await withSupabaseRetry(
      async () =>
        updatePlace(
          supabase,
          sessionId,
          { arrived_lat: punch.lat, arrived_lng: punch.lng, arrived_location_source: punch.source },
          { arrived_accuracy_m: accuracyMetersOf(punch.accuracyMeters) },
        ),
      'patch arrival location',
    )
  } catch {
    /* non-fatal: the stamp is already saved without coordinates */
  }
}
