import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8853',
  date: '2026-11-29',
  title: 'A job’s Pay calendar row always shows its door',
  kind: 'fix',
  highlights: [
    'On a job’s Edit tab the Pay calendar row now runs onto a second line when its words are long. Before, a long payer’s name pushed the press out of sight on a phone.',
    'On a phone the press now takes a thumb above and below its words. The reach was built before, and the row cut it off.',
    'At a desk the row reads the same when its words fit on one line.',
  ],
}

export default note
