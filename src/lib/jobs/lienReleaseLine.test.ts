import { describe, expect, it } from 'vitest'
import { releaseLineLien, releaseLineWords, type ReleaseLineFiling } from './lienReleaseLine'

// Every id, number and day here is made up.
const fmt = (ymd: string) => `<${ymd}>`
const lien = (id: string, over: Partial<ReleaseLineFiling> = {}): ReleaseLineFiling => ({ id, kind: 'affidavit', filed_at: '2026-11-09', recording_number: '2026-0000001', voided_at: null, ...over })
const release = (fields: Record<string, unknown>, filed_at: string | null = null) => ({ fields, created_at: '2026-12-02T18:00:00Z', filed_at })

describe('releaseLineLien', () => {
  it('reads the lien the release names', () => {
    const all = [lien('a1'), lien('a2', { recording_number: '2026-0000002', filed_at: '2026-11-20' })]
    expect(releaseLineLien(release({ releasesFilingId: 'a2' }), all)).toEqual({ how: 'live', instrument: '2026-0000002', filedYmd: '2026-11-20' })
  })

  it('says when the named lien is voided', () => {
    const all = [lien('a1', { voided_at: '2026-12-03T00:00:00Z' })]
    expect(releaseLineLien(release({ releasesFilingId: 'a1' }), all)).toMatchObject({ how: 'voided', instrument: '2026-0000001' })
  })

  it('gives a release with no key to the job’s one filed lien', () => {
    expect(releaseLineLien(release({}), [lien('a1')])).toMatchObject({ how: 'live', instrument: '2026-0000001' })
  })

  it('names no lien for a release with no key on a job with two filed liens', () => {
    expect(releaseLineLien(release({}), [lien('a1'), lien('a2')])).toEqual({ how: 'none' })
  })

  it('names no lien when the key points at no row, and never claims a voided or an unfiled lien by default', () => {
    expect(releaseLineLien(release({ releasesFilingId: 'gone' }), [lien('a1')])).toEqual({ how: 'none' })
    expect(releaseLineLien(release({}), [lien('a1', { voided_at: '2026-12-03T00:00:00Z' })])).toEqual({ how: 'none' })
    expect(releaseLineLien(release({}), [lien('a1', { filed_at: null })])).toEqual({ how: 'none' })
  })

  it('reads only affidavits as liens', () => {
    const all: ReleaseLineFiling[] = [{ id: 'n1', kind: 'notice_53_056', filed_at: '2026-10-01', recording_number: null }]
    expect(releaseLineLien(release({ releasesFilingId: 'n1' }), all)).toEqual({ how: 'none' })
  })
})

describe('releaseLineWords', () => {
  it('names the lien, the saved day and that the county has not recorded it', () => {
    expect(releaseLineWords(release({ releasesFilingId: 'a1' }), [lien('a1')], fmt)).toBe('for instrument 2026-0000001 · saved <2026-12-02> · not yet recorded')
  })

  it('names the county’s day and the release’s own number once they are kept', () => {
    expect(releaseLineWords(release({ releasesFilingId: 'a1', releaseInstrument: '2026-0000099' }, '2026-12-04'), [lien('a1')], fmt)).toBe('for instrument 2026-0000001 · recorded <2026-12-04> · instrument 2026-0000099')
  })

  it('never shows the lien’s number as the release’s own', () => {
    expect(releaseLineWords(release({ releasesFilingId: 'a1' }, '2026-12-04'), [lien('a1')], fmt)).toBe('for instrument 2026-0000001 · recorded <2026-12-04> · no instrument number kept')
  })

  it('names a lien with no number by its filed day', () => {
    expect(releaseLineWords(release({ releasesFilingId: 'a1' }), [lien('a1', { recording_number: ' ' })], fmt)).toBe('for the lien filed <2026-11-09> · saved <2026-12-02> · not yet recorded')
  })

  it('says a voided lien is voided', () => {
    expect(releaseLineWords(release({ releasesFilingId: 'a1' }), [lien('a1', { voided_at: '2026-12-03T00:00:00Z' })], fmt)).toBe('for instrument 2026-0000001, which is voided · saved <2026-12-02> · not yet recorded')
  })

  it('says a release names no lien', () => {
    expect(releaseLineWords(release({}), [lien('a1'), lien('a2')], fmt)).toBe('names no lien on this job · saved <2026-12-02> · not yet recorded')
  })

  it('tells two releases on one job apart', () => {
    const all = [lien('a1'), lien('a2', { recording_number: '2026-0000002' })]
    const one = releaseLineWords(release({ releasesFilingId: 'a1' }), all, fmt)
    const two = releaseLineWords(release({ releasesFilingId: 'a2' }), all, fmt)
    expect(one).not.toBe(two)
  })
})
