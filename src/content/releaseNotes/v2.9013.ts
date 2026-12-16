import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9013',
  date: '2026-11-30',
  title: 'HR file: an entry you are typing stays with the person you typed it on',
  kind: 'fix',
  highlights: [
    'Open another person’s file with an entry half typed, and the entry no longer shows on that file. Before, the words stayed in the box, one press from being filed on the wrong person.',
    'Nothing is cleared. The other file says where the entry is kept, and it is open again when you go back to the first person.',
    'The files you attached and what the entry corrects stay with it.',
  ],
}

export default note
