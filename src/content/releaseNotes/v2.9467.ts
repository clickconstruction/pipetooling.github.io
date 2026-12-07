import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9467',
  date: '2026-12-07',
  title: 'Lien desk: a lien past its suit day is not asked for its copies',
  kind: 'fix',
  highlights: [
    'A filed lien whose copies were never recorded as served, and whose suit day had passed, still led its Lien window with Serve the filed affidavit. To do still asked for the mailing.',
    'Now the window leads with The year to sue has run, and says the office answers it on the Lien desk under Suit day passed.',
    'To do and the copies window leave such a lien out. Its own Lien window still takes the service if it was made.',
  ],
}

export default note
