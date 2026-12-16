import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9371',
  date: '2026-12-05',
  title: 'Margin report: a cost that did not read offers Retry',
  kind: 'fix',
  highlights: [
    'When the jobs’ costs did not read, the Margin report said Try again and gave nothing to press. The only road was to load the page again.',
    'The line now has a Retry press where a second try can help. It reads the costs again and draws the report, with no reload.',
    'The line ends on one full stop. It used to end on two.',
  ],
}

export default note
