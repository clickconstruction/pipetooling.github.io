import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8992',
  date: '2026-11-29',
  title: 'Contract library: see what changed between two versions of a paper',
  kind: 'feature',
  highlights: [
    'A version on a paper’s History page has See what changed when its save changed the words.',
    'It lists the paragraphs taken out and the paragraphs added since the version before, and counts them.',
    'Long stretches that did not change are folded into one line.',
  ],
}

export default note
