import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9276',
  date: '2026-12-03',
  title: 'Lien window: a Retainage tab that reads the retainage notice',
  kind: 'feature',
  highlights: [
    'The Lien window has a new tab, Retainage, third after the notice. It says where the retainage notice stands, its days and who it goes to.',
    'A retainage row’s Lien window door on the Lien desk now opens that tab. It opened the Demand letter before.',
    'A mailed notice shows its day and each copy’s mail number, with a door to the page as it was mailed.',
    'The tab only reads. The notice is still drafted, approved and mailed on the Lien desk, and one door goes there.',
  ],
}

export default note
