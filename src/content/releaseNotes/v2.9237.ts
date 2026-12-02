import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9237',
  date: '2026-12-02',
  title: 'Dev seat: the command line plans',
  kind: 'feature',
  highlights: [
    'The dev seat\'s command line can now run a plan, the seat\'s own dry run. Nothing is written by it.',
    'The plan is printed in outline with its hash, and kept whole in a file. A person asked for a yes can open that file and read what was planned.',
    'It still does not write. An apply goes through the connector, quoting the plan\'s hash, as it does today.',
  ],
}

export default note
