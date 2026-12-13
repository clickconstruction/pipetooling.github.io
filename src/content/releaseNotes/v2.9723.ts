import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9723',
  date: '2026-12-13',
  title: 'Job Mode: a change order written for one of our own jobs says its hold',
  kind: 'feature',
  highlights: [
    'The Job Mode card now says when added work on the job waits on a change order written for that job (punch list #507).',
    'A write-up handed to Dispatch from the field holds from that moment. One the office wrote holds once a line adds money.',
    'The words say whose move it is and name the added work. The crew sees no price.',
    'The line goes by itself when the change order is signed, declined, replaced or deleted. A credit holds nothing.',
  ],
}

export default note
