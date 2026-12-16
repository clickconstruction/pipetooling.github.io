import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9005',
  date: '2026-11-29',
  title: 'Three buttons now say what they act on, for a screen reader',
  kind: 'fix',
  highlights: [
    'On a job’s Team row, the × beside each person now reads “Remove” with that person’s name.',
    'On Jobs → Subs, each row’s More button now says whose sheet and which job it is for.',
    'The way back from View as is now named by the words on it, so a search for “Exit impersonation” finds it.',
  ],
}

export default note
