import { describe, expect, it } from 'vitest'
import { jobReleaseStanding, releasesHeldOffPath, releaseStopWords } from './lienReleaseStanding'

// Every job, instrument and day here is made up.
type Row = { id: string; job_id: string; kind: string; amount: number; county: string | null; recording_number: string | null; filed_at: string | null; created_at: string; fields: unknown }
const lien = (over: Partial<Row> = {}): Row => ({ id: 'a1', job_id: 'j1', kind: 'affidavit', amount: 7420, county: 'Travis', recording_number: '2026-0412207', filed_at: '2026-11-09', created_at: '2026-11-09T15:00:00Z', fields: {}, ...over })
const release = (over: Partial<Row> = {}): Row => ({ ...lien(), id: 'r1', kind: 'release_of_record', amount: 0, filed_at: null, created_at: '2026-12-02T15:00:00Z', fields: { releasesFilingId: 'a1' }, ...over })
const fmt = (ymd: string) => ymd

describe('jobReleaseStanding', () => {
  it('reads no release on a filed lien', () => {
    expect(jobReleaseStanding([lien()])).toMatchObject({ state: 'none', savedYmd: '', recordedYmd: '', instrument: '' })
    expect(jobReleaseStanding([lien()]).lien?.id).toBe('a1')
    expect(jobReleaseStanding([])).toMatchObject({ state: 'none', lien: null, release: null })
  })

  it('reads a release that is only saved as saved, on the day its row was made, never as released', () => {
    const s = jobReleaseStanding([lien(), release()])
    expect(s).toMatchObject({ state: 'saved', savedYmd: '2026-12-02', recordedYmd: '', instrument: '' })
    expect(releaseStopWords(s, fmt)).toBe('Saved 2026-12-02 · not yet recorded at the county')
    // An evening instant keeps its day in the company calendar.
    expect(jobReleaseStanding([lien(), release({ created_at: '2026-12-03T00:30:00Z' })]).savedYmd).toBe('2026-12-02')
  })

  it('reads released on the county’s day, with the release’s own number and never the lien’s', () => {
    const s = jobReleaseStanding([lien(), release({ filed_at: '2026-12-04', fields: { releasesFilingId: 'a1', releaseInstrument: '2026-0431955' } })])
    expect(s).toMatchObject({ state: 'recorded', recordedYmd: '2026-12-04', instrument: '2026-0431955' })
    expect(releaseStopWords(s, fmt)).toBe('Released 2026-12-04')
    // The row's own recording number is the lien's, as every release row holds it: it is not the release's.
    expect(jobReleaseStanding([lien(), release({ filed_at: '2026-12-04' })]).instrument).toBe('')
  })

  it('reads each lien for itself on a job with two', () => {
    const second = lien({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })
    const firstOut = release({ filed_at: '2026-12-04' })
    // The first lien is released and the second is not: the job stands on the second, and does not read released.
    expect(jobReleaseStanding([lien(), second, firstOut])).toMatchObject({ state: 'none', lien: { id: 'a2' } })
    // The second is released and the first is not: the job stands on the first.
    expect(jobReleaseStanding([lien(), second, release({ id: 'r2', filed_at: '2026-12-04', fields: { releasesFilingId: 'a2' } })])).toMatchObject({ state: 'none', lien: { id: 'a1' } })
    // The second's release is saved: saved, not released.
    expect(jobReleaseStanding([lien(), second, firstOut, release({ id: 'r2', fields: { releasesFilingId: 'a2' } })])).toMatchObject({ state: 'saved', lien: { id: 'a2' }, release: { id: 'r2' } })
    // Both recorded: released, on the newest lien's release.
    expect(jobReleaseStanding([lien(), second, firstOut, release({ id: 'r2', filed_at: '2026-12-08', fields: { releasesFilingId: 'a2' } })])).toMatchObject({ state: 'recorded', recordedYmd: '2026-12-08' })
  })

  it('lets a release whose lien was voided read for itself', () => {
    expect(jobReleaseStanding([release()])).toMatchObject({ state: 'saved', lien: null })
    expect(jobReleaseStanding([release({ filed_at: '2026-12-04' })])).toMatchObject({ state: 'recorded', lien: null, recordedYmd: '2026-12-04' })
  })
})

describe('releasesHeldOffPath (finding 1013)', () => {
  const second = lien({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })
  it('counts a saved release on the lien the path is not on, when the bills owe again', () => {
    // Two liens, a release saved on the first: the path stands on the second, which has none.
    const live = [lien(), second, release()]
    const standing = jobReleaseStanding(live)
    expect(standing).toMatchObject({ state: 'none', lien: { id: 'a2' } })
    expect(releasesHeldOffPath(live, standing, 100)).toBe(1)
    // Nothing open: nothing holds it.
    expect(releasesHeldOffPath(live, standing, 0)).toBe(0)
    // Let go with money open on a reason: not held.
    expect(releasesHeldOffPath([lien(), second, release({ fields: { releasesFilingId: 'a1', releasedUnpaidReason: 'Settled.' } })], standing, 100)).toBe(0)
    // The county recorded it: never held.
    expect(releasesHeldOffPath([lien(), second, release({ filed_at: '2026-12-04' })], standing, 100)).toBe(0)
  })
  it('leaves out the release the path itself stands on', () => {
    const live = [lien(), release()]
    const standing = jobReleaseStanding(live)
    expect(standing).toMatchObject({ state: 'saved', release: { id: 'r1' } })
    expect(releasesHeldOffPath(live, standing, 100)).toBe(0)
  })
})
