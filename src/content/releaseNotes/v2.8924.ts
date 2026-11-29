import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8924',
  date: '2026-11-29',
  title: 'Bid Board: the J camera and folder say which job they open',
  kind: 'fix',
  highlights: [
    'A job with a Click number and no HCP number read “the job” on its J camera and J folder.',
    'Both now name the job by its number, so a bid with two jobs says whose photos and folder the pair opens.',
    'The green job chip on the row names such a job by its number too, where it read “Job”.',
  ],
}

export default note
