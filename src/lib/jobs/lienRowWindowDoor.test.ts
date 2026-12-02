import { describe, expect, it } from 'vitest'
import { LIEN_ROW_WINDOW_DOOR_WORDS, lienRowWindowDoor } from './lienRowWindowDoor'

// Every job here is made up.
describe('lienRowWindowDoor · a To do row’s door to its job’s Lien window (v2.9131, punch list #460)', () => {
  it('a row of one job has the door, on its own paper', () => {
    expect(lienRowWindowDoor({ jobId: 'j1', kind: 'notice', title: '701 · ZZ Elm Park' })).toEqual({ jobId: 'j1', paper: 'notice', words: 'Lien window ›', label: 'Open the Lien window for 701 · ZZ Elm Park' })
    expect(lienRowWindowDoor({ jobId: 'j2', kind: 'affidavit', title: '702 · ZZ Juniper' })!.paper).toBe('affidavit')
    expect(lienRowWindowDoor({ jobId: 'j3', kind: 'retainage', title: '703 · ZZ Fir Ridge' })!.paper).toBe('retainage')
    expect(LIEN_ROW_WINDOW_DOOR_WORDS).toBe('Lien window ›')
  })

  it('a GC’s run and a fold stand for several jobs and have none', () => {
    expect(lienRowWindowDoor({ jobId: null, kind: 'notice', title: 'ZZ Northgate Builders' })).toBeNull()
    expect(lienRowWindowDoor({ jobId: null, kind: 'affidavit', title: '3 affidavits', jobs: [{ jobId: 'a', title: 'a', dueOn: null }, { jobId: 'b', title: 'b', dueOn: null }] })).toBeNull()
    // A fold that kept a job's id still stands for its list.
    expect(lienRowWindowDoor({ jobId: 'a', kind: 'notice', title: '2 notices', jobs: [{ jobId: 'a', title: 'a', dueOn: null }, { jobId: 'b', title: 'b', dueOn: null }] })).toBeNull()
  })
})
