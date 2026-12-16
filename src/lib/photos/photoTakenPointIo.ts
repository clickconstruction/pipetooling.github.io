/**
 * Where a photo was taken (punch list #413, step 3), and where its time came from (punch list #496): the read
 * of one photo's own row. The lists of photos read a view that carries neither, so they are read here, by id,
 * when a photo is opened. Row security decides who reads it: whoever reads the photo's row.
 *
 * The press **Taken here** and the proof line both ask for the same row as a photo opens. Two asks for one
 * photo at the same moment share one read. Nothing is kept once the read has answered.
 *
 * Every read here fails quiet: a read that cannot answer means no press and no line is drawn.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { readJobPoints, readOffLotMiles } from '../clock/pressPlaceLineIo'
import { OFF_LOT_MILES_DEFAULT } from '../clock/pressPlace'
import type { LatLng } from '../jobTravelEstimate'
import { normalizeAddressForGeocodeKey } from '../map/normalizeAddressForGeocode'
import { takenPointFromRow, type TakenPoint } from '../paintedMap/paintedSpot'
import type { PhotoProofRow, PhotoProofSource } from './photoFacts'

const db = supabase as unknown as SupabaseClient

/** The photo sources whose rows keep a point. */
export type PhotoPointSource = PhotoProofSource

const TABLE: Record<PhotoPointSource, string> = { job: 'job_photo_notes', report: 'report_photos' }

const TAKEN_ROW_SELECT = 'taken_at_from, created_at, taken_lat, taken_lng, taken_accuracy_m'

const asked = new Map<string, Promise<PhotoProofRow | null>>()

async function readTakenRow(source: PhotoPointSource, id: string): Promise<PhotoProofRow | null> {
  try {
    const { data, error } = await db.from(TABLE[source]).select(TAKEN_ROW_SELECT).eq('id', id).maybeSingle()
    if (error) return null
    return (data as PhotoProofRow | null) ?? null
  } catch {
    return null
  }
}

/**
 * What a photo's own row says of its time and its place, or null: the row cannot be read, or the read failed.
 * Never an error to show. A row from before the column answers with no word of where its time came from.
 */
export function loadPhotoTakenRow(source: PhotoPointSource, id: string): Promise<PhotoProofRow | null> {
  const key = `${source}:${id}`
  const waiting = asked.get(key)
  if (waiting) return waiting
  const read = readTakenRow(source, id).finally(() => {
    asked.delete(key)
  })
  asked.set(key, read)
  return read
}

/** A photo's point, or null: it has none, the row cannot be read, or the read failed. Never an error to show. */
export async function loadPhotoTakenPoint(source: PhotoPointSource, id: string): Promise<TakenPoint | null> {
  return takenPointFromRow(await loadPhotoTakenRow(source, id))
}

/** What a photo's place is measured against: the job's own point and how far its lot reaches. */
export type PhotoProofGround = { jobPoint: LatLng | null; offLotMiles: number }

async function readJobPoint(jobId: string): Promise<LatLng | null> {
  try {
    const { data, error } = await db.from('jobs_ledger').select('job_address').eq('id', jobId).maybeSingle()
    if (error) return null
    const key = normalizeAddressForGeocodeKey((data as { job_address?: string | null } | null)?.job_address ?? '')
    if (key.length < 3) return null
    // The saved point of the job's address, as the Hours line reads it. Nothing here asks a service to place it.
    return (await readJobPoints([key])).get(key) ?? null
  } catch {
    return null
  }
}

/**
 * The job's saved point and the Settings number **Miles from the job** (punch list #504), read together once
 * for a job's photos. A job with no saved point, or a reader who cannot read the job, measures no place.
 */
export async function loadPhotoProofGround(jobId: string | null | undefined): Promise<PhotoProofGround> {
  const [jobPoint, offLotMiles] = await Promise.all([jobId ? readJobPoint(jobId) : Promise.resolve(null), readOffLotMiles().catch(() => OFF_LOT_MILES_DEFAULT)])
  return { jobPoint, offLotMiles }
}

/** The reads as one seam, so a screen's smoke hands in its own. */
export type PhotoProofIo = {
  row: (source: PhotoPointSource, id: string) => Promise<PhotoProofRow | null>
  ground: (jobId: string | null) => Promise<PhotoProofGround>
}

export const supabasePhotoProofIo: PhotoProofIo = { row: loadPhotoTakenRow, ground: loadPhotoProofGround }
