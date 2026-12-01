import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9101',
  date: '2026-11-30',
  title: 'Signing link: Show the code again says when the paper was already opened',
  kind: 'fix',
  highlights: [
    'On a waiting paper’s line, Show the code again opened a window that read "Waiting. Nobody has opened it yet." even when the person had opened the paper a minute before.',
    'The window now reads Opened, with the time, as soon as it shows. It still reads Waiting when nobody has opened the paper since the link was made.',
    'Nothing else changes: the same code shows, and no new link is made.',
  ],
}

export default note
