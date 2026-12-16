import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9456',
  date: '2026-12-07',
  title: 'Agreements: a paper tied to a record drops Not on a list at once',
  kind: 'fix',
  highlights: [
    'On a signed form’s record, a press can tie the paper to someone already on file. The Agreements line behind the window kept saying Not on a list until the page was read again.',
    'Now the list reads again as soon as the press lands, and the record stops offering Add to a list.',
  ],
}

export default note
