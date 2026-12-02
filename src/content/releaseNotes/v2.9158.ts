import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9158',
  date: '2026-12-02',
  title: 'Hours: the bids of a day as labels on a session',
  kind: 'feature',
  highlights: [
    'People → Hours shows the bids of a day as labels on the session, where a run of words used to be. Each label says what was done on the bid.',
    'A bid that was changed has a solid edge and one that was only opened has a dashed edge. Press a label to read more and to open the bid.',
    'A day of bids on the office job now says Bids and the count where the job was. The hours stay on that job for pay.',
    'The note on a session is what the person typed again. The clock out no longer writes the list of bids into it.',
  ],
}

export default note
