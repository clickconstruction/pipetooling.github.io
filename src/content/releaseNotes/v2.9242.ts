import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9242',
  date: '2026-12-02',
  title: 'Lien window: the paper tabs say which paper is open',
  kind: 'fix',
  highlights: [
    'On a computer the lit paper tab was told by its colour alone.',
    'The tabs now tell a screen reader which paper is open, as the phone’s bar already did.',
  ],
}

export default note
