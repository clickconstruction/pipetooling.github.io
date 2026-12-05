import { describe, expect, it } from 'vitest'
import { LIEN_ROW_WINDOW_DOOR_WORDS, lienRowWindowDoor } from './lienRowWindowDoor'

// Every job here is made up.
describe('lienRowWindowDoor · a To do row’s door to its job’s Lien window (v2.9131, punch list #460)', () => {
  it('a row of one job has the door, on its own paper', () => {
    expect(lienRowWindowDoor({ jobId: 'j1', kind: 'notice', title: '701 · ZZ Elm Park' })).toEqual({ jobId: 'j1', paper: 'notice', lienId: null, words: 'Lien window ›', label: 'Open the Lien window for 701 · ZZ Elm Park' })
    expect(lienRowWindowDoor({ jobId: 'j2', kind: 'affidavit', title: '702 · ZZ Juniper' })!.paper).toBe('affidavit')
    expect(lienRowWindowDoor({ jobId: 'j3', kind: 'retainage', title: '703 · ZZ Fir Ridge' })!.paper).toBe('retainage')
    expect(LIEN_ROW_WINDOW_DOOR_WORDS).toBe('Lien window ›')
  })

  it('a Lien in place row, where counsel is due, opens on the affidavit’s tab: its paper is the filed lien (v2.9363, finding 891)', () => {
    expect(lienRowWindowDoor({ jobId: 'j5', kind: 'suit', title: '705 · ZZ Test Birch Run', lienId: 'lien-c' })).toEqual({ jobId: 'j5', paper: 'affidavit', lienId: null, words: 'Lien window ›', label: 'Open the Lien window for 705 · ZZ Test Birch Run' })
  })

  it('a release row’s door is the release’s, on the row’s own filed lien (v2.9356, finding 882)', () => {
    // A job with two filed liens: each row names its own, so Release of record opens on the one the row is about.
    const first = lienRowWindowDoor({ jobId: 'j4', kind: 'release', title: '704 · ZZ Ash Way', lienId: 'lien-a' })!
    const second = lienRowWindowDoor({ jobId: 'j4', kind: 'release', title: '704 · ZZ Ash Way', lienId: 'lien-b' })!
    expect([first.paper, first.lienId]).toEqual(['release', 'lien-a'])
    expect([second.paper, second.lienId]).toEqual(['release', 'lien-b'])
    // A release row that names no lien still opens Release of record, where the tab picks.
    expect(lienRowWindowDoor({ jobId: 'j4', kind: 'release', title: '704 · ZZ Ash Way' })).toMatchObject({ paper: 'release', lienId: null })
    // No other paper carries a lien, whatever the row holds.
    expect(lienRowWindowDoor({ jobId: 'j2', kind: 'affidavit', title: '702 · ZZ Juniper', lienId: 'lien-a' })).toMatchObject({ paper: 'affidavit', lienId: null })
  })

  it('a GC’s run and a fold stand for several jobs and have none', () => {
    expect(lienRowWindowDoor({ jobId: null, kind: 'notice', title: 'ZZ Northgate Builders' })).toBeNull()
    expect(lienRowWindowDoor({ jobId: null, kind: 'affidavit', title: '3 affidavits', jobs: [{ jobId: 'a', title: 'a', dueOn: null }, { jobId: 'b', title: 'b', dueOn: null }] })).toBeNull()
    // A fold that kept a job's id still stands for its list.
    expect(lienRowWindowDoor({ jobId: 'a', kind: 'notice', title: '2 notices', jobs: [{ jobId: 'a', title: 'a', dueOn: null }, { jobId: 'b', title: 'b', dueOn: null }] })).toBeNull()
  })
})
