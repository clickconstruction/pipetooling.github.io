import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9166',
  date: '2026-12-02',
  title: 'Contract library: Escape right after a letter asks before it closes',
  kind: 'fix',
  highlights: [
    'Escape pressed in the same instant as the last letter typed used to close the library with no ask. The words were lost.',
    'The library now reads the form at the key press itself. It asks Close without saving? however fast the key follows.',
    'A form you did not change still closes in one press.',
  ],
}

export default note
