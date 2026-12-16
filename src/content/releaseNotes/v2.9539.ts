import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9539',
  date: '2026-12-08',
  title: 'Signing page: five things moved into place on a phone',
  kind: 'fix',
  highlights: [
    'Full screen is now the icon alone, in the top right corner of the paper’s box. It no longer takes a row of its own, so the paper sits right under its title (finding 1046).',
    'Under a typed signature the date sits on its own line at the right edge, and the signature stays at the left (finding 1047).',
    '*Where should your signed copy go?* and its two presses are centred. The box’s own label stays at the left (finding 1048).',
    '*How electronic signing works* runs on after the last sentence where it started a line of its own, and the *Thank you* card opens with less empty space over its heading (findings 1049 and 1051).',
  ],
}

export default note
