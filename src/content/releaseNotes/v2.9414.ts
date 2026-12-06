import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9414',
  date: '2026-12-06',
  title: 'Agreements: a lost signal offers Retry',
  kind: 'fix',
  highlights: [
    'When the Agreements list could not be read for lack of signal, it said nothing was saved and offered no way to read again.',
    'It now says the list could not load, with Retry, and reads again by itself when the signal is back.',
  ],
}

export default note
