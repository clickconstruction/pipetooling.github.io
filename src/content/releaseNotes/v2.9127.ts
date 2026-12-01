import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9127',
  date: '2026-12-01',
  title: 'Materials on site: a Ledger value beside Worth, and site prices for the office alone',
  kind: 'feature',
  highlights: [
    'A site’s screen has a Ledger value tile beside Worth. It is Worth times a multiplier the company sets for that site.',
    'A dev or a controller sets the multiplier where it sits and says why. The reason, who set it and the day show on the tile.',
    'The multiplier changes that one figure. Worth, and the price of a part that comes up short, stay as they were.',
    'A site’s prices are read by the office alone. A client login reads none of them.',
  ],
}

export default note
