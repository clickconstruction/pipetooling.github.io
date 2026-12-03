import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9267',
  date: '2026-12-03',
  title: 'Lien release: a job with no payment recorded no longer reads paid',
  kind: 'fix',
  highlights: [
    'A filed lien on a job with nothing open and no payment recorded no longer reads paid. Payoffs says no payment is recorded and offers Record the payment.',
    'On the Lien board such a lien moves from Paid awaiting release back to Lien in place until a payment is recorded.',
    'The Release of record tab holds its print, download and save on such a job. The office can still release it through the prompt with its three boxes.',
    'The Lien window’s head says to record the payment first on such a job, where it said to file the release.',
  ],
}

export default note
