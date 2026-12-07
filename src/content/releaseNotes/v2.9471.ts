import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9471',
  date: '2026-12-07',
  title: 'Lien window: a held release on a job’s other lien shows on the Release step',
  kind: 'fix',
  highlights: [
    'A job with two filed liens follows the lien that has no release. A release saved on the other lien and held by open bills was not said anywhere on the steps.',
    'Now the Release step counts it. It reads 1 saved on another lien, held, and it is marked as ours until the payment is recorded.',
    'A job with one lien, a paid job and a release the county has recorded read as before.',
  ],
}

export default note
