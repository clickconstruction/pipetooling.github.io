import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9393',
  date: '2026-12-06',
  title: 'Lien desk: a filed lien keeps its suit day',
  kind: 'fix',
  highlights: [
    'On the Lien desk, a filed lien lost its suit day eight days after its last day to file. Its Lien in place row never drew, so Call counsel never came up.',
    'The desk now reads every filed lien’s day, however old. A lien close to its suit day gets its row, its red chip and its place in the count under Lien in place.',
    'The suit day itself is worked out as before. The job’s own Liens window already showed it.',
  ],
}

export default note
