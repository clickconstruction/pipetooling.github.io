import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9030',
  date: '2026-11-29',
  title: 'Pipeline on a phone: the search box has room to type in',
  kind: 'fix',
  highlights: [
    'On a phone, a filter chip in the Pipeline’s search box used to squeeze the box until its hint read “Search HC”.',
    'A chip that does not fit now drops to a second line inside the box, and the place you type takes the first.',
    'With no chip applied the box is one line, as before. At a desk nothing changes.',
  ],
}

export default note
