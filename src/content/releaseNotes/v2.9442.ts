import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9442',
  date: '2026-12-07',
  title: 'Permits: a robot reads the best permits each morning',
  kind: 'feature',
  highlights: [
    'Each morning after the permits come in, a robot reads every permit in We want it, then every one in Acceptable. It never reads Likely not a fit.',
    'For each one it writes a note from what the app already holds: the name’s permits this year, the plumbers on its jobs, our bids with it, who to ask for and the lot.',
    'Every fact says where it came from, and the note says what it could not find. It reads our own records and nothing outside the building.',
    'This change is the groundwork. The note shows on the skim in the next one.',
  ],
}

export default note
