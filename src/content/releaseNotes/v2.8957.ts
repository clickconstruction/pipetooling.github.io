import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8957',
  date: '2026-11-29',
  title: 'State roll: a dev can load what a search found, after seeing the counts',
  kind: 'infra',
  highlights: [
    'A dev can now load a search’s finds onto the State roll. A dry run shows the counts first, and nothing lands until it is confirmed.',
    'A match by name alone, a person marked do not contact and one of our own licenses are held, and counted.',
    'A loaded find is not checked yet. It shows grey on the person’s sheet until someone here checks it.',
    'No find is loaded by this change. The first load waits on the owner’s yes.',
  ],
}

export default note
