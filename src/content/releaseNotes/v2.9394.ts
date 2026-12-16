import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9394',
  date: '2026-12-06',
  title: 'Lien desk: a filed lien’s chip no longer opens a notice',
  kind: 'fix',
  highlights: [
    'On the Lien desk’s To do, the chip on a Lien in place row was a door. It opened a monthly notice with details missing, for a lien that is already filed.',
    'That chip is now a plain tag, as a release’s chip is. Only a notice’s chip and an affidavit’s chip open their paper.',
    'The row’s own press and its Lien window door are unchanged.',
  ],
}

export default note
