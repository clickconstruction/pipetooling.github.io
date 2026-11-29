import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8946',
  date: '2026-11-29',
  title: 'Schedule look: the banner stops offering Ask right after you asked',
  kind: 'fix',
  highlights: [
    'After an ask was kept, a stage’s card moved on to Go or hold, and the banner over it still offered Ask.',
    'The banner now says what is owed and the day you asked, with no Ask press.',
    'The press comes back after two days with no answer, or when something new is open that nobody asked about.',
  ],
}

export default note
