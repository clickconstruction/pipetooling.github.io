/**
 * The read of one opened photo's own row (punch list #413 and #496), and of what its place is measured against.
 * The press Taken here and the proof line ask for the same row at the same moment and share one read. Every read
 * fails quiet. Every address and place here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  asks: [] as Array<{ table: string; select: string }>,
  photo: null as Record<string, unknown> | null,
  photoError: null as unknown,
  jobAddress: '12 Larkspur Ln, Lawrence KS' as string | null,
  jobError: null as unknown,
  points: [] as Array<Record<string, unknown>>,
  miles: 0.5 as unknown,
  throws: false,
}))

vi.mock('../supabase', () => {
  const answer = (table: string) => {
    if (db.throws) throw new Error('no network')
    if (table === 'jobs_ledger') return { data: db.jobError ? null : { job_address: db.jobAddress }, error: db.jobError }
    if (table === 'app_settings') return { data: { value_num: db.miles }, error: null }
    if (table === 'address_geocodes') return { data: db.points, error: null }
    return { data: db.photoError ? null : db.photo, error: db.photoError }
  }
  const chain = (table: string) => {
    const q: Record<string, unknown> = {}
    for (const step of ['eq', 'in', 'is']) q[step] = () => q
    q.maybeSingle = async () => answer(table)
    q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve().then(() => answer(table)).then(resolve, reject)
    return q
  }
  return {
    supabase: {
      from: (table: string) => ({
        select: (select: string) => {
          db.asks.push({ table, select })
          return chain(table)
        },
      }),
    },
  }
})

import { loadPhotoProofGround, loadPhotoTakenPoint, loadPhotoTakenRow } from './photoTakenPointIo'

beforeEach(() => {
  db.asks = []
  db.photo = { taken_at_from: 'file', created_at: '2026-12-08T20:41:00Z', taken_lat: 39.0005, taken_lng: -95, taken_accuracy_m: 6 }
  db.photoError = null
  db.jobAddress = '12 Larkspur Ln, Lawrence KS'
  db.jobError = null
  db.points = [{ address_normalized: '12 larkspur ln, lawrence ks', lat: 39, lng: -95 }]
  db.miles = 0.5
  db.throws = false
})

describe('the read of an opened photo’s own row', () => {
  it('reads a job photo and a report photo from their own tables', async () => {
    expect(await loadPhotoTakenRow('job', 'p1')).toMatchObject({ taken_at_from: 'file', taken_lat: 39.0005 })
    await loadPhotoTakenRow('report', 'r1')
    expect(db.asks.map((a) => a.table)).toEqual(['job_photo_notes', 'report_photos'])
    expect(db.asks[0]!.select).toBe('taken_at_from, created_at, taken_lat, taken_lng, taken_accuracy_m')
  })

  it('shares one read between the press and the line when both ask as a photo opens', async () => {
    const [point, row] = await Promise.all([loadPhotoTakenPoint('job', 'p1'), loadPhotoTakenRow('job', 'p1')])
    expect(point).toEqual({ lat: 39.0005, lng: -95, accuracyM: 6 })
    expect(row).toMatchObject({ taken_at_from: 'file' })
    expect(db.asks).toHaveLength(1)
    // Nothing is kept once it has answered: the next open reads again.
    await loadPhotoTakenRow('job', 'p1')
    expect(db.asks).toHaveLength(2)
  })

  it('answers null, never an error, when the row cannot be read', async () => {
    db.photoError = { message: 'permission denied', code: '42501' }
    expect(await loadPhotoTakenRow('job', 'p1')).toBeNull()
    expect(await loadPhotoTakenPoint('job', 'p1')).toBeNull()
    db.photoError = null
    db.photo = null
    expect(await loadPhotoTakenRow('job', 'p2')).toBeNull()
    db.throws = true
    expect(await loadPhotoTakenRow('job', 'p3')).toBeNull()
  })
})

describe('what a photo’s place is measured against', () => {
  it('reads the saved point of the job’s address and the Settings number', async () => {
    expect(await loadPhotoProofGround('job-1')).toEqual({ jobPoint: { lat: 39, lng: -95 }, offLotMiles: 0.5 })
  })

  it('measures no place for a job with no address, no saved point, or a reader who cannot read the job', async () => {
    db.jobAddress = ''
    expect((await loadPhotoProofGround('job-1')).jobPoint).toBeNull()
    db.jobAddress = '12 Larkspur Ln, Lawrence KS'
    db.points = []
    expect((await loadPhotoProofGround('job-1')).jobPoint).toBeNull()
    db.jobError = { message: 'permission denied', code: '42501' }
    expect((await loadPhotoProofGround('job-1')).jobPoint).toBeNull()
    expect((await loadPhotoProofGround(null)).jobPoint).toBeNull()
  })

  it('falls back to a quarter mile and no point when nothing can be read', async () => {
    db.throws = true
    expect(await loadPhotoProofGround('job-1')).toEqual({ jobPoint: null, offLotMiles: 0.25 })
  })
})
