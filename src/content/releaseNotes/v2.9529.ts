import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9529',
  date: '2026-12-08',
  title: 'Bid Board: each bid says in words whether a robot has it, and where the robot is',
  kind: 'feature',
  highlights: [
    'A live bid on the Bid Board now says its robot in one line of words under its name, like “Robot 2 picked it up at 9:02 AM. Plans: reading the sheets.”',
    'A bid no robot has says why: the next round picks it up, or what stops the robot, with the press that mends it in the line.',
    'A bar of five parts under the words shows the robot’s run: Plans, Counts, Takeoff, Pricing and The number.',
    'The line takes the place of the robot’s ring and its key. A won, lost or started bid keeps its small robot mark with the grade.',
  ],
}

export default note
