import { describe, expect, it } from 'vitest'
import { billedLienFilingFacts, type BilledLienFilingRow } from './billedLienFilingFacts'
import { buildLienPayRunway } from './lienPayRunway'

const row = (over: Partial<BilledLienFilingRow> & Pick<BilledLienFilingRow, 'id' | 'kind'>): BilledLienFilingRow => ({ job_id: 'j', filed_at: null, created_at: '2026-12-06T15:00:00Z', recording_number: null, fields: {}, served_at: null, serve_due: null, ...over })
const createdYmd = (iso: string) => iso.slice(0, 10)

describe('the filing facts a billed row stands on (finding 976)', () => {
  const first = row({ id: 'a1', kind: 'affidavit', filed_at: '2026-12-06', recording_number: '111', serve_due: '2026-12-11' })
  const second = row({ id: 'a2', kind: 'affidavit', filed_at: '2026-12-06', recording_number: '222', serve_due: '2026-12-11', served_at: '2026-12-07' })

  it('one recorded release on a job with two liens leaves the other lien on its clock', () => {
    const release = row({ id: 'r2', kind: 'release_of_record', filed_at: '2026-12-06', fields: { releasesFilingId: 'a2' } })
    const facts = billedLienFilingFacts([first, second, release], createdYmd)
    expect(facts).toEqual({ filedYmd: '2026-12-06', servedYmd: null, serveDueYmd: '2026-12-11', releasedYmd: null })
    // The row's runway asks for the copies again instead of drawing nothing.
    const runway = buildLienPayRunway({ openBalance: 100, todayYmd: '2026-12-06', lastWorkYmd: '2026-10-15', isSub: true, propertyKind: '', expectedPayYmd: null, ...facts })
    expect(runway.state).toBe('filed')
    expect(runway.serveByYmd).toBe('2026-12-11')
  })

  it('stands on the lien still open when the earlier one is released, with that lien\'s own service', () => {
    const release = row({ id: 'r1', kind: 'release_of_record', filed_at: '2026-12-08', fields: { releasesFilingId: 'a1' } })
    expect(billedLienFilingFacts([first, second, release], createdYmd)).toEqual({ filedYmd: '2026-12-06', servedYmd: '2026-12-07', serveDueYmd: '2026-12-11', releasedYmd: null })
  })

  it('reads released only once every lien is released, on the latest county day', () => {
    const r1 = row({ id: 'r1', kind: 'release_of_record', filed_at: '2026-12-08', fields: { releasesFilingId: 'a1' } })
    const r2 = row({ id: 'r2', kind: 'release_of_record', filed_at: '2026-12-09', fields: { releasesFilingId: 'a2' } })
    expect(billedLienFilingFacts([first, second, r1, r2], createdYmd).releasedYmd).toBe('2026-12-09')
  })

  it('a release saved with no county day releases nothing', () => {
    const saved = row({ id: 'r1', kind: 'release_of_record', fields: { releasesFilingId: 'a1' } })
    expect(billedLienFilingFacts([first, saved], createdYmd).releasedYmd).toBeNull()
  })

  it('one lien and a release that names no lien reads as before', () => {
    const loose = row({ id: 'r', kind: 'release_of_record', filed_at: '2026-12-09' })
    expect(billedLienFilingFacts([first, loose], createdYmd)).toEqual({ filedYmd: '2026-12-06', servedYmd: null, serveDueYmd: '2026-12-11', releasedYmd: '2026-12-09' })
  })

  it('an affidavit with no filing day dates from the day it was made, and no rows read as nothing', () => {
    expect(billedLienFilingFacts([row({ id: 'a', kind: 'affidavit', created_at: '2026-11-30T18:00:00Z' })], createdYmd).filedYmd).toBe('2026-11-30')
    expect(billedLienFilingFacts([], createdYmd)).toEqual({ filedYmd: null, servedYmd: null, serveDueYmd: null, releasedYmd: null })
  })

  it('a recorded release with no lien on file reads for itself', () => {
    expect(billedLienFilingFacts([row({ id: 'r', kind: 'release_of_record', filed_at: '2026-12-09' })], createdYmd)).toEqual({ filedYmd: null, servedYmd: null, serveDueYmd: null, releasedYmd: '2026-12-09' })
  })
})
