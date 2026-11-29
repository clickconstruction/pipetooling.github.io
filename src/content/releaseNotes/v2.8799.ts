import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8799',
  date: '2026-11-28',
  title: 'Messages: the lists of who is waiting try again by themselves before they say they could not load',
  kind: 'fix',
  highlights: [
    'In Messages a red line sometimes said the app was busy renewing your sign-in. One press on Retry then worked.',
    'The lists now try again by themselves when that happens, so the line should seldom show.',
    'With no signal the page says so about a second later than it did, since it tries again first.',
  ],
}

export default note
