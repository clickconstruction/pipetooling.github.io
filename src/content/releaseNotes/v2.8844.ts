import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8844',
  date: '2026-11-29',
  title: 'A real job can require a paper no attorney has read yet',
  kind: 'feature',
  highlights: [
    'A job can now require a paper built from settings before an attorney has read it. Before, only a ZZ Test job could.',
    'The settings page still warns in amber that the paper is not yet read as it reads today.',
    'People can read and sign such a paper, and its settings can be changed.',
  ],
}

export default note
