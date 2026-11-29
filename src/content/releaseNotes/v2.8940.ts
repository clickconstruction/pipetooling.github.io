import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8940',
  date: '2026-11-29',
  title: 'The NDA builder: fill in and read the paper before you keep it',
  kind: 'feature',
  highlights: [
    'The builder’s last step now shows the whole paper as the other side will read it, always open. Before, it sat folded behind Read the words.',
    'A word you typed for the site sits in the paper as an underlined value. Press it to change it right there, with Keep and Cancel.',
    'A value the level filled in is bold, and a word still missing is marked in amber where it goes.',
  ],
}

export default note
