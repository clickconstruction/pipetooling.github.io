import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9124',
  date: '2026-11-30',
  title: 'Signing code: say you saw one person sign, not the whole list',
  kind: 'feature',
  highlights: [
    'Under a signing code, one press marked every signed line as seen. You could not say you saw some people sign and not others.',
    'Each signed line now has its own press, I saw them sign. It marks that one paper.',
    'The press for the whole list is still under it, for when you watched everyone. It shows once two or more lines wait.',
    'After you marked someone, "Kept. You saw 1 person sign." stayed under the list when the next person signed. It now goes once someone new signs.',
  ],
}

export default note
