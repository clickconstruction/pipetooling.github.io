import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9160',
  date: '2026-12-02',
  title: 'Clock out: where in the day each bid was seen is kept with your list',
  kind: 'infra',
  highlights: [
    'Nothing on screen changes yet. This is what the bar of the day on People → Hours will be drawn from.',
    'When you clock out with your list of bids, the app now keeps when each bid was in front of you, in five-minute steps.',
    'Only the bids you keep on your list are saved this way. A bid you take off the list keeps no times.',
    'The office reads these with your list, as it reads the list today. A crew lead does not.',
  ],
}

export default note
