import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9251',
  date: '2026-12-03',
  title: 'Dev seat: the command line writes what was planned',
  kind: 'feature',
  highlights: [
    'The dev seat\'s command line can now apply a plan. It takes the file the plan step wrote and nothing else, so it cannot write what was not planned.',
    'A write is a person\'s to run. At a terminal it shows the plan and waits for the first letters of the plan\'s hash. An agent\'s line is refused.',
    'The seat still runs the plan again and refuses a write whose plan has moved. A plan\'s file is written once.',
  ],
}

export default note
