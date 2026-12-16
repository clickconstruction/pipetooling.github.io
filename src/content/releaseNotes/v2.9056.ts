import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9056',
  date: '2026-11-30',
  title: 'Contract library: a paper’s page says who signed each version',
  kind: 'feature',
  highlights: [
    'Under each version, a paper’s History page now says how many copies were signed and how many still wait.',
    'Who signed opens the names and the days under that version, each with its signed PDF.',
    'When the wording is newer than what some people signed, the top of the page says how many, and lists them on a press.',
  ],
}

export default note
