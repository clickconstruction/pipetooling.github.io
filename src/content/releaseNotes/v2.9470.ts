import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9470',
  date: '2026-12-07',
  title: 'Lien window: a notice whose month is still running says when it opens',
  kind: 'fix',
  highlights: [
    'A job with work in the month still running read Draft the notice, with a press to the Lien desk. The desk lists the job from the 1st of the next month, so the press landed on a list with no row for it.',
    'Now the window says Nothing due yet and names the day the notice opens and its last day to mail. No press is drawn.',
    'A retainage notice that is due leads instead, with its own press to the list that holds the job.',
  ],
}

export default note
