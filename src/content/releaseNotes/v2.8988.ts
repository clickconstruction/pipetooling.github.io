import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8988',
  date: '2026-11-29',
  title: 'Contract library: a paper’s own page keeps listing a copy that was taken back or deleted',
  kind: 'feature',
  highlights: [
    'A copy that was sent and then taken back stays on the paper’s History page, marked Taken back with the day.',
    'A signed copy that was deleted stays listed too, and its words can still be opened.',
    'The count at the top of the page now includes them.',
  ],
}

export default note
