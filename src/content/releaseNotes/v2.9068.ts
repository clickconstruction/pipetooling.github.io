import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9068',
  date: '2026-11-30',
  title: 'A paper that holds a blank can be sent, and a blank with no value holds the send by name',
  kind: 'feature',
  highlights: [
    'A paper that holds a blank now sends. The signer reads each blank filled, and the signed PDF prints the values.',
    'A blank with no value holds the send. The window names each empty blank and says where you set it.',
    'A signed copy opened in the app shows the value each blank read, not the braces.',
    'Two blanks have no source yet: our company’s name and the day the base was signed. A paper that holds one is not sent.',
  ],
}

export default note
