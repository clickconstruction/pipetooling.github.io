import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9213',
  date: '2026-12-02',
  title: 'Liens: a saved release no longer stops the suit watch',
  kind: 'fix',
  highlights: [
    'A release that was saved and not yet recorded at the county took its lien off the watch for the last day to file suit.',
    'The watch now keeps that lien until Recorded on is kept, because the lien stands on the county’s record until then.',
    'The lien runway on a billed job and the Legal packet’s lien clock follow the same rule. Each reads released on the county’s day alone.',
  ],
}

export default note
