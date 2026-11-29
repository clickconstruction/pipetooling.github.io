import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8956',
  date: '2026-11-29',
  title: 'View as: the search finds the sample accounts',
  kind: 'fix',
  highlights: [
    'In the View as window, typing Sample now lists the sample accounts. Before, it found nobody.',
    'Typing a role lists that role’s people and then its sample account, marked as a sample.',
  ],
}

export default note
