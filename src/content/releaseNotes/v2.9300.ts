import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9300',
  date: '2026-12-03',
  title: 'Clock out: say about how long a bid you added took',
  kind: 'feature',
  highlights: [
    'A bid you add to your day by hand now asks About how long? with four presses: 15 min, 30 min, 1 hour and 2 hours.',
    'It starts on 15 min. The time is your own estimate and is kept with your list.',
    'A bid the app saw is asked nothing. Its time is the time the app saw.',
  ],
}

export default note
