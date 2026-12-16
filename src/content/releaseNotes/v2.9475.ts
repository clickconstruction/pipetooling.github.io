import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9475',
  date: '2026-12-07',
  title: 'Lien desk: a job with two liens past their suit day is not asked for either one’s copies',
  kind: 'fix',
  highlights: [
    'A lien past its suit day left To do’s Print and mail. On a job with two such liens, one of them stayed there, and the Board kept a plain chip for the job beside the lapsed one.',
    'Now every lien past its suit day leaves Print and mail and the Board’s copies bin. Its one place is Suit day passed.',
    'The wait line of such a lien no longer strings two dashes together.',
  ],
}

export default note
