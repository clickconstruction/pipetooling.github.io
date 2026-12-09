import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9560',
  date: '2026-12-08',
  title: 'Change orders: two mends from the first look on the live site',
  kind: 'fix',
  highlights: [
    'On a phone, the links at the foot of a change order’s status sheet are now as tall as every other press. So is the change order’s name on its row (punch list #491).',
    'A draft change order with no customer picked now shows its *This contract* strip at full strength. Its bid, its job and *Copy & open Google Doc* all work before you pick the customer.',
    '*Add the final copy’s link* on such a draft asks you to pick the customer first, because the link’s box opens after that.',
    'Closing the status window with Escape puts the keyboard back on the bars that opened it.',
  ],
}

export default note
