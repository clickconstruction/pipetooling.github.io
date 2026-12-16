import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9705',
  date: '2026-12-11',
  title: 'Under the hood: one reading of how long a question waited',
  kind: 'infra',
  highlights: [
    'Groundwork for a new reading on the Bridge. The app can now work out the middle wait for each kind of question, such as an RFI or a customer’s message, for the last 30 days beside the 90 days before.',
    'Each kind is read alone and the change is a percent, such as 54% shorter. A kind with too few questions says so and gives no percent.',
    'A question nobody has answered yet counts at its wait so far, so a month never reads fast by leaving it out.',
    'Nothing changes on any screen yet. The card on the Bridge comes next.',
  ],
}

export default note
