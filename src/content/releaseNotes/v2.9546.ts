import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9546',
  date: '2026-12-08',
  title: 'Estimates: a change order’s page names its contract',
  kind: 'feature',
  highlights: [
    'A change order’s page in Estimates now has a *This contract* strip under its title. It names the bid, the job and the site, and each one is a door (punch list #491).',
    'The strip adds up the contract as it stands today: its price, the signed change orders, the price now, and what still waits on the customer. It is the same sum as the list on Bids → Change Order.',
    'Every change order on the contract is a chip in the strip. A press on a chip opens that change order.',
    '*Copy & open Google Doc* is on the page for a draft, a sent and a signed change order. On a draft, *Add the final copy’s link* takes you to the box the finished Doc’s link goes in, and every list then shows it as *Final copy*.',
  ],
}

export default note
