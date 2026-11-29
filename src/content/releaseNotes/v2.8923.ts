import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8923',
  date: '2026-11-29',
  title: 'Job Summary: the hours are read again each time you open the tab',
  kind: 'fix',
  highlights: [
    'Job Summary’s Hours and days now read again each time you open the tab, as Labor beside them does. Before, they could stand up to an hour old.',
    'The hours you saw last still draw at once, so the tab opens as fast as before. The new hours take their place a moment later.',
  ],
}

export default note
