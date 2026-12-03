import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9295',
  date: '2026-12-03',
  title: 'Lien window: an override serves one release, and the Retainage tab reads the job as it is now',
  kind: 'fix',
  highlights: [
    'The three boxes behind Release it anyway now serve one release. After that release is saved, or voided, a new one asks for the boxes, the reason and the note again.',
    'The Lien window reads the day our contract ended and the retainage held when it opens. Opened right after Edit Job kept them, it no longer says no retainage is recorded.',
    'Void on a filing’s line is a taller press, and the Retainage tab no longer says the same thing twice at its foot.',
  ],
}

export default note
