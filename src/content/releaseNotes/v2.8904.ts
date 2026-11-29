import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8904',
  date: '2026-11-29',
  title: 'People, HR: a file opened by its link comes into view',
  kind: 'fix',
  highlights: [
    'A link to a person’s HR file now folds the queue and brings the file into view. Before, the file opened far down the page with no sign on the first screen.',
    'A link that names no one says so in one line, brought into view. The line stays if the page draws again.',
    'A link made with a person’s login opens that person’s file.',
  ],
}

export default note
