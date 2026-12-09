import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9581',
  date: '2026-12-09',
  title: 'Estimates: an empty change order on a bid is not swept away',
  kind: 'fix',
  highlights: [
    'A change order that is on a bid or on a job now shows in the Estimates list even while it is empty (punch list #491).',
    '*Clean up empty drafts* no longer counts it and no longer deletes it. The button takes only drafts that are on nothing.',
    'A new, empty change order you put on a bid from its page stays when you leave the page.',
  ],
}

export default note
