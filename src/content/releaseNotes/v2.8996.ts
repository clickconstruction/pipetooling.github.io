import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8996',
  date: '2026-11-29',
  title: 'Contract library: a paper’s History page names the right version for an old copy',
  kind: 'fix',
  highlights: [
    'When a paper’s words came back to an earlier wording, an old copy now reads the version that stood when it went, not the newest one that reads alike.',
    'Two copies sent to the same company no longer have presses that read alike: each says the day it was sent.',
    'Open the PDF now says what it did, and the Outside the library rows no longer show under a paper’s page.',
  ],
}

export default note
