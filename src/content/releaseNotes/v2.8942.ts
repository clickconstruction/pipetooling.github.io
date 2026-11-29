import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8942',
  date: '2026-11-29',
  title: 'People, HR: a link that names no one says so at the top of the page',
  kind: 'fix',
  highlights: [
    'When a link to an HR file names no one, the line that says so now stands above the queue of reports. Before, the queue could push it below the screen.',
    'Show the queue now tells a screen reader that the queue is folded.',
    'On a phone, Show the queue stands a thumb tall.',
  ],
}

export default note
