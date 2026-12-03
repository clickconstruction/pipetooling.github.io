import { describe, expect, it } from 'vitest'
import { VOID_REFUSAL_WORDS, affidavitVoidRefusal, affidavitVoidRefusalWindow, filingVoidPressSelector, recordedReleaseVoidWindow, releaseVoidTakesWords } from './lienVoidRefusal'
import { plainWordsFailures } from '../plainWords'

// Every id, number and day here is made up.
const fmt = (ymd: string) => `<${ymd}>`
const row = (over: Record<string, unknown>) => ({ id: 'x', job_id: 'j1', kind: 'affidavit', amount: 100, county: 'Travis', recording_number: '2026-0000001', filed_at: '2026-11-09' as string | null, created_at: '2026-11-09T15:00:00Z', fields: {} as unknown, ...over })
const lien = (id = 'a1', over: Record<string, unknown> = {}) => row({ id, ...over })
const release = (id = 'r1', over: Record<string, unknown> = {}) => row({ id, kind: 'release_of_record', filed_at: null, created_at: '2026-12-02T18:00:00Z', fields: { releasesFilingId: 'a1' }, ...over })

describe('affidavitVoidRefusal', () => {
  it('lets the void go on with no release', () => {
    const a = lien()
    expect(affidavitVoidRefusal(a, [a])).toBeNull()
  })

  it('refuses while a saved release names the lien', () => {
    const a = lien()
    expect(affidavitVoidRefusal(a, [a, release()])).toEqual({ kind: 'saved', releaseId: 'r1', savedYmd: '2026-12-02' })
  })

  it('refuses with the county’s day and the release’s own number once it is recorded', () => {
    const a = lien()
    const r = release('r1', { filed_at: '2026-12-04', fields: { releasesFilingId: 'a1', releaseInstrument: '2026-0000099' } })
    expect(affidavitVoidRefusal(a, [a, r])).toEqual({ kind: 'recorded', releaseId: 'r1', recordedYmd: '2026-12-04', instrument: '2026-0000099' })
  })

  it('reads each lien for itself on a job with two', () => {
    const a = lien()
    const b = lien('a2', { recording_number: '2026-0000002' })
    const all = [a, b, release('r2', { fields: { releasesFilingId: 'a2' } })]
    expect(affidavitVoidRefusal(a, all)).toBeNull()
    expect(affidavitVoidRefusal(b, all)).toMatchObject({ kind: 'saved', releaseId: 'r2' })
  })

  it('reads a release saved before the key was kept as the one filed lien’s own', () => {
    const a = lien()
    expect(affidavitVoidRefusal(a, [a, release('r1', { fields: {} })])).toMatchObject({ kind: 'saved', releaseId: 'r1' })
  })

  it('refuses nothing for a record that is not a filed affidavit', () => {
    const draft = lien('a1', { filed_at: null })
    expect(affidavitVoidRefusal(draft, [draft, release()])).toBeNull()
    const notice = row({ id: 'n1', kind: 'notice_53_056' })
    expect(affidavitVoidRefusal(notice, [notice, release()])).toBeNull()
    const r = release()
    expect(affidavitVoidRefusal(r, [lien(), r])).toBeNull()
  })
})

describe('affidavitVoidRefusalWindow', () => {
  it('sends the person to the release, and names the press for the act', () => {
    const w = affidavitVoidRefusalWindow({ kind: 'saved', releaseId: 'r1', savedYmd: '2026-12-02' }, fmt)
    expect(w).toEqual({
      title: 'Void the release first',
      message: 'This lien has a release of record, saved <2026-12-02>. A release needs its lien.\n\nVoid the release. Then void the affidavit.',
      confirmLabel: 'Take me there ›',
      cancelLabel: 'Cancel',
    })
  })

  it('says the county’s record stands, and offers the release of record beside Close', () => {
    const w = affidavitVoidRefusalWindow({ kind: 'recorded', releaseId: 'r1', recordedYmd: '2026-12-04', instrument: '2026-0000099' }, fmt)
    expect(w).toEqual({
      title: 'The county recorded this lien’s release',
      message: 'The release was recorded <2026-12-04> as 2026-0000099. The county’s record stands.\n\nAsk counsel before either paper is voided.',
      confirmLabel: 'Go to the release of record ›',
      cancelLabel: 'Close',
    })
    expect(w.danger).toBeUndefined()
  })

  it('leaves the number out when none is kept', () => {
    const w = affidavitVoidRefusalWindow({ kind: 'recorded', releaseId: 'r1', recordedYmd: '2026-12-04', instrument: '' }, fmt)
    expect(w.message.startsWith('The release was recorded <2026-12-04>. The county’s record stands.')).toBe(true)
  })
})

describe('the void of a release the county recorded', () => {
  it('takes words only once the county’s day is kept', () => {
    expect(releaseVoidTakesWords(release())).toBe(false)
    expect(releaseVoidTakesWords(release('r1', { filed_at: '2026-12-04' }))).toBe(true)
    expect(releaseVoidTakesWords(lien())).toBe(false)
  })

  it('opens on the safe press, with the act red and named', () => {
    const w = recordedReleaseVoidWindow(release('r1', { filed_at: '2026-12-04', fields: { releaseInstrument: '2026-0000099' } }), fmt)
    expect(w).toEqual({
      title: 'The county recorded this release',
      message: 'It was recorded <2026-12-04> as 2026-0000099. Voiding it here does not undo the county’s record.\n\nAsk counsel first.',
      confirmLabel: 'Void the release anyway',
      cancelLabel: 'Keep the release',
      danger: true,
      cancelIsSafe: true,
    })
  })
})

describe('the words on the way', () => {
  it('are plain words', () => {
    const windows = [
      affidavitVoidRefusalWindow({ kind: 'saved', releaseId: 'r1', savedYmd: '2026-12-02' }, () => 'December 2, 2026'),
      affidavitVoidRefusalWindow({ kind: 'recorded', releaseId: 'r1', recordedYmd: '2026-12-04', instrument: '2026-0000099' }, () => 'December 4, 2026'),
      recordedReleaseVoidWindow(release('r1', { filed_at: '2026-12-04' }), () => 'December 4, 2026'),
    ]
    for (const text of [...windows.flatMap((w) => w.message.split('\n\n')), ...Object.values(VOID_REFUSAL_WORDS)]) expect(plainWordsFailures(text), text).toEqual([])
  })

  it('finds a line’s Void press', () => {
    expect(filingVoidPressSelector('r1')).toBe('[data-lien-filing-row="r1"] [data-lien-filing-void]')
  })
})
