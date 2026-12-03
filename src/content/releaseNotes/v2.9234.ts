import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9234',
  date: '2026-12-02',
  title: 'Release of record: a blank line on the paper is named before the save',
  kind: 'fix',
  highlights: [
    'On a job with no property facts, the release printed a blank line for the owner and the legal description. The tab said nothing.',
    'A line above the buttons now names each fact the paper would print blank, and where it is fixed.',
    'The buttons do not wait on it. A release that is owed can still be made.',
  ],
}

export default note
