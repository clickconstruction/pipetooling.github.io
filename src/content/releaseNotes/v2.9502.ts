import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9502',
  date: '2026-12-07',
  title: 'Dev seat: a change order draft can be made on a bid',
  kind: 'feature',
  highlights: [
    'A session at the dev seat can fill out a change order on a bid. It makes the same draft in Estimates that Bids → Change order makes when you press Send for signature and then Create draft.',
    'It takes the form’s cost lines, days and revised completion date. Each priced line is a line of the draft, and their sum is its total.',
    'It shows the draft before it writes, and says what to look at twice, such as a change order already on the bid.',
    'It makes the draft only. Sending it for signature is still your press on the draft in Estimates.',
  ],
}

export default note
