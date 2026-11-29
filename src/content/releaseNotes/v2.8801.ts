import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8801',
  date: '2026-11-28',
  title: 'Papers before a job opens: a login with no People file gets a door',
  kind: 'fix',
  highlights: [
    'A login tied to no People file cannot sign a job’s paper. The card that says so now names the presses that fix it, Create roster row or Link account on the person’s desk.',
    'On that card the office gets Open your desk, which opens the desk in a new tab. Everyone else gets Call office. Back on the card after the fix, it offers Read and sign by itself.',
    'On a job’s Documents tab, the table of who has signed has Open their desk on the row of a person who cannot sign yet.',
    'A line over that table names everyone who cannot sign yet, so the office knows before anybody calls from a locked job.',
  ],
}

export default note
