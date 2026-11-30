import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8997',
  date: '2026-11-29',
  title: 'Copies sent before tonight now record the wording they carry, where it can be told',
  kind: 'infra',
  highlights: [
    'A copy of a library paper sent before copies recorded their wording now records it, when its words match a wording the app kept.',
    'When two wordings of a paper read alike, the copy takes the one that stood on the day it was sent.',
    'A copy whose words match no kept wording is left as it was. Nothing on a screen changes.',
  ],
}

export default note
