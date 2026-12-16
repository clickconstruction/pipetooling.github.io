import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9491',
  date: '2026-12-07',
  title: 'Bids: the ground for checking a robot’s fixtures row by row',
  kind: 'infra',
  highlights: [
    'A bid set Beside me can now keep an answer on every fixture the robot found: right, wrong count, or set aside.',
    'A fixture the robot missed can be written down against its read.',
    'A fixture you fixed lands in your count at your number, not the robot’s.',
    'Nothing changes on a screen yet. The window that asks the answers is the next change.',
  ],
}

export default note
