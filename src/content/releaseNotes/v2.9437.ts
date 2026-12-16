import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9437',
  date: '2026-12-07',
  title: 'Lien desk To do: the two older ways the list was grouped are taken out',
  kind: 'infra',
  highlights: [
    'To do has been one list by what you do since last week, and Date the same rows by the day.',
    'The code that grouped the list by the Board’s bins, and a phone’s list by the due day, was still there and drew nothing.',
    'It is removed. Nothing on the screen changes.',
  ],
}

export default note
