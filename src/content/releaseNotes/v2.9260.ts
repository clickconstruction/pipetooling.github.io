import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9260',
  date: '2026-12-03',
  title: 'Lien window: a lien with a release is not voided out from under it',
  kind: 'fix',
  highlights: [
    'Void on a filed lien that has a release of record no longer goes through. A window says to void the release first.',
    'Take me there lights Void on the release’s own line. Once the release is voided, the lien’s line says it can be voided now.',
    'When the county has already recorded the release, the window says the county’s record stands. Go to the release of record shows the county’s day and number, and voids nothing.',
    'Void on a release the county recorded now asks first. Keep the release is the safe press.',
  ],
}

export default note
