import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9450',
  date: '2026-12-07',
  title: 'On site: a box on a job you are not on says so',
  kind: 'fix',
  highlights: [
    'A link to a box on a job you are not on used to say the box was not on this job any more. That was not true.',
    'Now the page says This box is on a job you are not on, and to ask the office to add you to that job.',
    'It shows nothing of that job: no name, no number and no address.',
    'A box on a job with papers to sign first says so, and opens once they are signed.',
  ],
}

export default note
