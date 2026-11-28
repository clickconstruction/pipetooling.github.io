import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8780',
  date: '2026-11-28',
  title: 'Prospects: a call logged on the deck is on their Messages thread too',
  kind: 'feature',
  highlights: [
    'Once a prospect has a Messages thread, a call you log on the deck is written there too.',
    'An Answered with words typed is a logged call on their thread, so Follow up reads it as our move made.',
    'A call nobody picked up is a team note on their thread. So is an Answered with nothing typed.',
    'A prospect with no thread is as before: the call is on the deck alone.',
  ],
}

export default note
