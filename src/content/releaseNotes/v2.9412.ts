import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9412',
  date: '2026-12-06',
  title: 'Pipeline: one release no longer hides a job\'s other lien',
  kind: 'fix',
  highlights: [
    'On a job with two filed liens, recording a release for one took the lien line off the job\'s row in Billed.',
    'The other lien still stood, with its copies still to serve.',
    'The row now reads each lien for itself. Its line stays until every lien on the job is released.',
  ],
}

export default note
