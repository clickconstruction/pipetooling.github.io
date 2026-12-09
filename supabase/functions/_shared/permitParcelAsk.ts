import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { permitCity } from './permitCities.ts'
import {
  addressQuery,
  askableParcelId,
  askablePoint,
  bexarAddressQuery,
  bexarAddressWhere,
  bexarLotIdsOf,
  bexarNeedsPoint,
  factsInCounty,
  idQuery,
  neighbourPointQuestion,
  neighbourSources,
  parcelFactsByAddress,
  parcelFactsFromBexarAddress,
  parcelFactsById,
  parcelFactsByPoint,
  parcelSourceFor,
  pointQuery,
  pointQueryOf,
  pointQuestion,
  QUESTION_JOIN,
  sourceForId,
  streetDirections,
  streetParts,
  type ParcelSource,
} from './permitParcels.ts'
import { BEXAR_PARCEL_FIELDS, BEXAR_PARCELS_QUERY, parcelFactsFromCounty, parcelFactsFromCountyAtPoint, parcelLookupKey, situsWhere } from './permitLookup.ts'

/**
 * The county's record of one lot, asked one way by everyone who asks (punch list #464, step 4, the
 * lot read ahead). The card's press (`permit-lookup`, kind `parcel`) and the morning's robot
 * (`permit-research`) both come here, so a lot the robot read ahead is the lot a person's press
 * would have read: the same layers, the same questions in the same order, the same facts.
 *
 * This file asks and answers. It keeps nothing: each caller writes its own row in `permit_lookups`,
 * and only the press decides when a kept row is asked again.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The parcel id the permit's own feed row carries, as the feed wrote it, when the city's county
 * has an id to ask by. Read with the service client: the list the app reads (`research_permits_v2`)
 * does not carry the row. Held to the permit at the address being looked up, since the answer is
 * kept under that address. Null on any miss, so the lookup falls back to the address and the point.
 */
export async function parcelIdOnPermit(admin: SupabaseClient, home: ParcelSource, permitId: unknown, key: string, fn = 'permit-lookup'): Promise<string | null> {
  if (!home.id || typeof permitId !== 'string' || !UUID.test(permitId)) return null
  const { data, error } = await admin.from('permits').select(`city, address, parcel_id:raw->>${home.id.permitKey}`).eq('id', permitId).maybeSingle()
  if (error) console.warn(JSON.stringify({ fn, permit: error.message }))
  const row = data as { city?: string | null; address?: string | null; parcel_id?: unknown } | null
  if (!row || parcelLookupKey(row.city ?? '', row.address) !== key) return null
  const text = typeof row.parcel_id === 'string' || typeof row.parcel_id === 'number' ? String(row.parcel_id).trim() : ''
  return text === '' ? null : text
}

/** Which layers a lot is asked on, and by what. `countySource` null is Bexar, whose layer keeps the address as one string. */
export type LotAsk = {
  /** The layer of the city's own county. Null for Bexar and for a city the list does not hold. */
  homeSource: ParcelSource | null
  /** The layer asked first: the home county's, or the neighbour whose id the permit carries. */
  countySource: ParcelSource | null
  /** The id as that layer keeps it, when the permit carries one. */
  parcelId: string | null
  address: string | null
  lat: unknown
  lng: unknown
}

/** What the county said, in the shape of a `permit_lookups` row: the questions asked, and the facts or the reason. */
export type LotAnswer = { query: string; found: boolean; facts: Record<string, unknown>; error: string | null }

type Fetcher = (url: string, init: { headers: Record<string, string> }) => Promise<Response>

/**
 * Ask the county for one lot. Never throws: a source that fails answers with its reason, and
 * `query` says how far the asking got, since each question is written down before it is asked.
 */
export async function askCountyForLot(lot: LotAsk, fetcher: Fetcher = fetch): Promise<LotAnswer> {
  const { homeSource, countySource, parcelId, address } = lot
  let query = ''
  let found = false
  let facts: Record<string, unknown> = {}
  let error: string | null = null
  try {
    if (countySource && homeSource) {
      // Travis, Hays, Comal, Guadalupe, and Williamson for Austin over the county line: the id the permit carries where the county has one, then the number and the street name, then the permit's point when the street address has no parcel.
      const source = countySource
      const byId = idQuery(source, parcelId)
      const parts = streetParts(address)
      const point = askablePoint(lot.lat, lot.lng)
      const askAt = async (layer: ParcelSource, params: URLSearchParams): Promise<unknown> => {
        const res = await fetcher(`${layer.queryUrl}?${params.toString()}`, { headers: { Accept: 'application/json' } })
        const json = await res.json().catch(() => ({}))
        if (!res.ok || (json as { error?: unknown }).error) throw new Error(`the county answered ${res.status}: ${JSON.stringify((json as { error?: unknown }).error ?? {}).slice(0, 160)}`)
        return json
      }
      const ask = (params: URLSearchParams) => askAt(source, params)
      if (!byId && !parts && !point) error = 'nothing to look up'
      else {
        let f = null
        // The layer whose parcel answers: the one asked first, or a neighbour at the point.
        let answered = source
        const asked: string[] = []
        // Each question is written down before it is asked, so a failure's row says how far the asking got.
        const noteAsked = (q: string) => {
          asked.push(q)
          query = asked.join(QUESTION_JOIN)
        }
        if (byId) {
          noteAsked(byId.get('where') ?? '')
          f = parcelFactsById(source, await ask(byId))
        }
        if (!f && parts) {
          const params = addressQuery(source, parts)
          noteAsked(params.get('where') ?? '')
          f = parcelFactsByAddress(source, await ask(params), parts)
        }
        if (!f && point) {
          noteAsked(pointQuestion(point))
          f = parcelFactsByPoint(source, await ask(pointQuery(source, point)))
        }
        // The city's own county holds nothing at the point: the lot may be over the county line.
        if (!f && point) {
          for (const neighbour of neighbourSources(source)) {
            noteAsked(neighbourPointQuestion(neighbour, point))
            f = parcelFactsByPoint(neighbour, await askAt(neighbour, pointQuery(neighbour, point)))
            if (f) {
              answered = neighbour
              break
            }
          }
        }
        if (f) {
          found = true
          facts = factsInCounty(homeSource, answered, f)
        }
      }
    } else {
      // Bexar: the house number and the street name, then the permit's point when the address has no parcel. An address with no house number is asked as one string, as before.
      const parts = streetParts(address)
      const where = parts ? bexarAddressWhere(parts) : situsWhere(address)
      const point = askablePoint(lot.lat, lot.lng)
      const ask = async (params: URLSearchParams): Promise<unknown> => {
        const res = await fetcher(`${BEXAR_PARCELS_QUERY}?${params.toString()}`, { headers: { Accept: 'application/json' } })
        const json = await res.json().catch(() => ({}))
        if (!res.ok || (json as { error?: unknown }).error) throw new Error(`the county answered ${res.status}: ${JSON.stringify((json as { error?: unknown }).error ?? {}).slice(0, 160)}`)
        return json
      }
      if (!where && !point) error = 'nothing to look up'
      else {
        let f = null
        let atPoint: unknown = null
        if (where) {
          query = where
          if (parts) {
            const answered = await ask(bexarAddressQuery(parts))
            // Several lots under one address (a centre on a loop, a campus), or a row there on the opposite stretch of the street ("N LOOP 1604 E" for "N 1604 W"): the address cannot say which lot, so the permit's point is asked and the lot under it is the one.
            const asked = streetDirections(address)
            let underPoint: Set<string> | null = null
            if (point && bexarNeedsPoint(answered, parts, asked)) {
              query = [query, pointQuestion(point)].join(QUESTION_JOIN)
              atPoint = await ask(pointQueryOf(BEXAR_PARCEL_FIELDS, point))
              underPoint = bexarLotIdsOf(atPoint)
            }
            f = parcelFactsFromBexarAddress(answered, parts, underPoint, asked)
          } else {
            f = parcelFactsFromCounty(await ask(new URLSearchParams({ where, outFields: BEXAR_PARCEL_FIELDS, returnGeometry: 'false', resultRecordCount: '3', f: 'json' })))
          }
        }
        if (!f && point) {
          // The point's answer is read once: it was asked above when every row at the address was passed by.
          if (atPoint === null) {
            query = [query, pointQuestion(point)].filter(Boolean).join(QUESTION_JOIN)
            atPoint = await ask(pointQueryOf(BEXAR_PARCEL_FIELDS, point))
          }
          f = parcelFactsFromCountyAtPoint(atPoint)
        }
        if (f) {
          found = true
          facts = f
        }
      }
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  }
  return { query, found, facts, error }
}

/**
 * The whole of a lot's asking for a caller that holds only the permit: the county's layer for its
 * city, the id its feed row carries, and the layer that id belongs to. The press works these out
 * itself, since it also weighs them against the row it kept.
 */
export async function lotAskOf(admin: SupabaseClient, permit: { id: string; city: string; address: string | null; lat: unknown; lng: unknown }, key: string, fn: string): Promise<LotAsk> {
  const homeSource = parcelSourceFor(permitCity(permit.city)?.county)
  const permitParcelId = homeSource !== null ? await parcelIdOnPermit(admin, homeSource, permit.id, key, fn) : null
  const countySource = homeSource !== null ? sourceForId(homeSource, permitParcelId) : null
  const parcelId = countySource !== null ? askableParcelId(countySource, permitParcelId) : null
  return { homeSource, countySource, parcelId, address: permit.address, lat: permit.lat, lng: permit.lng }
}
