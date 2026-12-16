import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9141',
  date: '2026-12-01',
  title: 'Lien desk Board: Lien in place, Paid awaiting release and Lien released',
  kind: 'feature',
  highlights: [
    'The Board now follows a lien after it is filed. Three bins come after Filed · copies to mail: Lien in place, Paid awaiting release and Lien released, joined by arrows.',
    'Lien in place holds every filed lien that still has money owed, the same liens Payoffs counts. It read Served and held only the last 30 days, so its count is higher now.',
    'A lien must be sued on within a year of the last day its affidavit could be filed. Its chip turns amber and shows the days left from 90 days out, and red from 30. A lien past that day moves to Suit day passed · lien lapsed.',
    'A paid lien’s chip says where its release stands. A released lien stays on the Board for 90 days.',
  ],
}

export default note
