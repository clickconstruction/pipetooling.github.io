import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8980',
  date: '2026-11-29',
  title: 'Send a paper: a company that signed for a development is not asked again for an address in it',
  kind: 'fix',
  highlights: [
    'In Send a paper, naming an address that is in a development now counts the papers sent from that development’s page. A company that signed one is not sent the paper again, and the window says the day it signed.',
    'A copy of the development’s paper that is still out is offered to send again, in place of a second paper.',
    'An address in no development is asked as before.',
  ],
}

export default note
