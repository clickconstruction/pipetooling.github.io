import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9504',
  date: '2026-12-08',
  title: 'Bids: opening a bid no longer counts as working on it',
  kind: 'fix',
  highlights: [
    'Your bids today listed a bid under Bids you worked on today when you had only opened its Takeoffs or Labor tab. It now lists that bid under Opened, nothing changed.',
    'The cause was two things the tab sets up by itself on a first open: it picks the Default takeoff book, and it starts the labor estimate. Both were read as your change. The bid’s History now says the app made them.',
    'Opening a robot’s own bid no longer writes anything to it. You still see the Default takeoff book and the labor the robot left.',
  ],
}

export default note
