import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9001',
  date: '2026-11-30',
  title: 'HR file: Standing says what the person is today, and what a stretch adds to the Timeline',
  kind: 'fix',
  highlights: [
    'The top of the Standing window now answers for today, one fact a line: what the person is, and since when. Before, it read the kind and both days in one line.',
    'When no stretch covers today the window says so. It then names the stretch that ended last and the one that starts next.',
    'Under each form a line says what the press adds to the person’s Timeline, before you press. A stretch with a first day and a last day adds two lines.',
  ],
}

export default note
