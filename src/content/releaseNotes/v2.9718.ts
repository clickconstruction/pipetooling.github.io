import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9718',
  date: '2026-12-11',
  title: 'Prospects: the Never called heading on the Prospect List draws its dash',
  kind: 'fix',
  highlights: [
    'On the Prospect List, the Never called heading read a backslash, a u and four digits where a dash was meant. It now reads “Never called (1) — oldest first, matches the calling queue” (finding 1102).',
  ],
}

export default note
