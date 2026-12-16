import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9171',
  date: '2026-12-02',
  title: 'A signing code ends with its window, even after View as',
  kind: 'fix',
  highlights: [
    'A signing code on your screen ends when its window goes away. That now holds when View as changes who the tab is.',
    'Before, the code kept working for the rest of its hour, and no screen could end it.',
  ],
}

export default note
