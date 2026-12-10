import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9646',
  date: '2026-12-09',
  title: 'Job Mode: the card says when a part is running low',
  kind: 'feature',
  highlights: [
    'On your Dashboard, the Job Mode card’s line On this job now reads 1 part running low when a part on your job has under a week left (punch list #503).',
    'The count matches the Running low list on the Tally’s On site tab. Tap Materials on site on the card to open the list.',
    'It sends no alert to a phone. A job with no cage or box, or with no part low, adds nothing to the line.',
  ],
}

export default note
