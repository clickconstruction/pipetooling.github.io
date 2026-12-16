import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9589',
  date: '2026-12-09',
  title: 'Bid Board Health: a person’s breakdown shows their weeks, and copies its own link',
  kind: 'feature',
  highlights: [
    'The Breakdown window on a People card has a new block: The weeks. One bar a week for the last 26, stacked by won, waiting and lost.',
    'Press a week to list the person’s bids sent that week.',
    'On a phone the bars are wide enough to press and scroll sideways in their own box, opened on this week.',
    'The foot of the window has Copy the link, which copies the breakdown’s own address.',
  ],
}

export default note
