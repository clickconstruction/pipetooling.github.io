import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8951',
  date: '2026-11-29',
  title: 'Deleting a job: it says when it is done, and the confirm names the job',
  kind: 'fix',
  highlights: [
    'After a job is deleted, a line now says so and where a dev can put it back. Before, the window closed and said nothing.',
    'The confirm’s press says Delete job and the job’s number, not Delete alone.',
    'The confirm labels the number HCP only when it is an HCP number. A job with the app’s own number reads Job number.',
  ],
}

export default note
