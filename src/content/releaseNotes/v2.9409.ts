import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9409',
  date: '2026-12-06',
  title: 'Development page: the strip of looks no longer runs its names together on a turned phone',
  kind: 'fix',
  highlights: [
    'On a phone turned on its side, the strip of looks drew its desk form in too little room. The names ran over the next look’s number.',
    'The strip now measures itself. When the names do not fit, it draws the sliding row a phone has.',
    'A desk wide enough for the names is unchanged.',
  ],
}

export default note
