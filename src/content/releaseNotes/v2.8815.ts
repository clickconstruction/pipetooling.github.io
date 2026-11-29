import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8815',
  date: '2026-11-28',
  title: 'The Tell the dev wrench no longer covers the last line of a page',
  kind: 'fix',
  highlights: [
    'At a desk the wrench floats at the bottom left. On a page that ended there it sat on the last line, and no scroll moved the line out.',
    'A page now leaves room for the wrench at its foot. Scroll to the end and the last line stands above it.',
    'The wrench has not moved. A page shorter than the window looks as it did, and nothing changes on a phone or in print.',
  ],
}

export default note
