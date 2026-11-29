import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8838',
  date: '2026-11-28',
  title: 'A trade’s own page says the year of a certificate that is good into next year',
  kind: 'fix',
  highlights: [
    'On a trade partner’s page, an insurance certificate good into next year now reads good to Nov 24, 2027. It read good to Nov 24, the day it was filed.',
    'The same holds in Spanish, and for a certificate that ran out last year.',
    'A day in this year reads as before.',
  ],
}

export default note
