import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9179',
  date: '2026-12-02',
  title: 'Release of record: the payment date is checked before the paper goes out',
  kind: 'fix',
  highlights: [
    'A release printed and saved with its payment date cleared read "as of" a dash. A day still to come was taken too.',
    'Print for notarization, Download PDF and Save release record now wait until the date is set to today or a day before it.',
    'A line under the date says what is wrong. A saved release keeps its date, so check it before you save.',
  ],
}

export default note
