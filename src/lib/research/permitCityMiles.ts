/**
 * Permits, whether a city's drive counts (punch list #302; moved here for punch list #464, step 4). It
 * stands in a file of its own so the morning's research on the edge reads a permit's band by the same
 * rule the skim does: `permitCityDoors.ts` keeps a browser's last city, which the edge cannot hold.
 * Pure: no React, no Supabase, no browser.
 */
import { permitCity } from '../../../supabase/functions/_shared/permitCities'
import { haversineMeters, TRAVEL_ROAD_WINDING_FACTOR, type LatLng } from '../jobTravelEstimate'

const METERS_PER_MILE = 1609.344

/** A city further from the office than this is one the office travels to on purpose. */
export const FAR_CITY_MILES = 50

/**
 * Whether the drive counts in a card's score for this city. In a city the office is in, a short
 * drive lifts a card and a long one sinks it. In a city the whole of which is a long drive, every
 * card would read "70 miles away" and sink alike, so the miles stay on the card and off the score.
 */
export function scoresMiles(city: string | null | undefined, office: LatLng | null): boolean {
  const c = permitCity(city)
  if (!c || !office) return true
  const miles = (haversineMeters(office, c.center) * TRAVEL_ROAD_WINDING_FACTOR) / METERS_PER_MILE
  return miles <= FAR_CITY_MILES
}
