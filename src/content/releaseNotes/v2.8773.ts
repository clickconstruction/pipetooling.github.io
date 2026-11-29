import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8773',
  date: '2026-11-28',
  title: 'Messages: a row in New says how long the person has waited, in a chip by the name',
  kind: 'feature',
  highlights: [
    'A row in New said its wait in small grey words under the name, such as “yesterday” or “three weeks ago”. Now it wears the amber chip the rows in Needs a reply have: “Our move · 3 h”, “1 d” or “23 d”.',
    'The chip counts from the person’s last message. It is the same count in New, in Needs a reply and on the Answer all card, so a person keeps their number as they move.',
    'The number is bold, apart from its words, so the eye can run down the waits alone.',
    'The grey line under the name now says only who they are with and how the message came in.',
  ],
}

export default note
