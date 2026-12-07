import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9423',
  date: '2026-12-07',
  title: 'Lien desk: a held release reads held everywhere',
  kind: 'fix',
  highlights: [
    'When a payment was taken off after a release was saved, the Release of record tab held the release. Payoffs still said to sign it and record it.',
    'Payoffs now says the same as the tab, with Record the payment as its press.',
    'The lien is no longer counted as paid. Its chip returns to Lien in place and reads release held.',
  ],
}

export default note
