import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { JOB_BUILD_DOOR_WORDS, jobBuildDoor, jobBuildOnJobWords } from './jobBuildDoor'
import type { BookPaperRow, PickablePaper } from './jobPapers'

// Made-up papers. A settings list here is only a marker that the paper is built from settings.
const DEF = { settings: [], fields: [], levels: [] }
const row = (id: string, name: string, built = false): BookPaperRow => ({ id, document_name: name, book_body_html: built ? null : '<p>x</p>', book_body_format: 'html', audience: 'staff', ...(built ? { settings_def: DEF } : {}) }) as BookPaperRow
const pick = (id: string, name: string, built = false): PickablePaper => ({ bookDocumentId: id, paperName: name, isForm: false, hasWords: true, built, from: '' })

describe('Build one from settings, on a job', () => {
  it('with one built paper to pick, opens that paper’s settings', () => {
    expect(jobBuildDoor([row('a', 'Site rules'), row('b', 'ZZ Test built paper', true)], [pick('a', 'Site rules'), pick('b', 'ZZ Test built paper', true)])).toEqual({ kind: 'open', paper: { bookDocumentId: 'b', paperName: 'ZZ Test built paper' } })
  })
  it('with two or more, asks which', () => {
    const door = jobBuildDoor([row('b', 'Built one', true), row('c', 'Built two', true)], [pick('b', 'Built one', true), pick('c', 'Built two', true)])
    expect(door).toEqual({ kind: 'choose', papers: [{ bookDocumentId: 'b', paperName: 'Built one' }, { bookDocumentId: 'c', paperName: 'Built two' }] })
  })
  it('when the only built paper is on the job already, says so and points to its row', () => {
    const door = jobBuildDoor([row('a', 'Site rules'), row('b', 'ZZ Test built paper', true)], [pick('a', 'Site rules')])
    expect(door).toEqual({ kind: 'on-job', names: ['ZZ Test built paper'] })
    expect(jobBuildOnJobWords(['ZZ Test built paper'])).toBe('This job already requires ZZ Test built paper. Change its settings on its row.')
    expect(jobBuildOnJobWords(['Built one', 'Built two'])).toBe('This job already requires Built one and Built two. Change their settings on their rows.')
  })
  it('with no paper built from settings in the library, there is nothing to build from', () => {
    expect(jobBuildDoor([row('a', 'Site rules')], [pick('a', 'Site rules')])).toEqual({ kind: 'none' })
    expect(jobBuildDoor([], [])).toEqual({ kind: 'none' })
  })
  it('the words pass the plain-words rules', () => {
    for (const w of [JOB_BUILD_DOOR_WORDS.notHere, JOB_BUILD_DOOR_WORDS.pick, JOB_BUILD_DOOR_WORDS.byHand, jobBuildOnJobWords(['A paper'])]) expect(plainWordsFailures(w)).toEqual([])
    expect(JOB_BUILD_DOOR_WORDS.open).toBe('Build one from settings')
  })
})
