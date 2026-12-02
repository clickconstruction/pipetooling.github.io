import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9175',
  date: '2026-12-02',
  title: 'Lien window: Go to the release of record shows where to work',
  kind: 'fix',
  highlights: [
    'The blue press Go to the release of record did nothing you could see when the Release of record tab was already open.',
    'It now scrolls the tab to Print for notarization, Download PDF and Save release record, and lights them for a moment.',
    'While money or a check holds the release, it lands on the line that says what holds it.',
  ],
}

export default note
