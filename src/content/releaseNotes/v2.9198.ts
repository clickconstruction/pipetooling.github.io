import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9198',
  date: '2026-12-02',
  title: 'Offsets: a person with nothing to settle has no Settle up row',
  kind: 'fix',
  highlights: [
    'A person whose hours, pay report and payment were all deleted kept a Settle up row. It read settled, with a dash in every column, and no press took it away.',
    'Settle up now leaves out a person with no pay report, no charge, no credit and no counted hours.',
    'A person paid in full keeps their settled row, since their pay report is still there.',
  ],
}

export default note
