import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9089',
  date: '2026-11-30',
  title: 'Signing on a phone: the first Submit signature press goes through',
  kind: 'fix',
  highlights: [
    'On a phone, a signer who read the paper for a minute or more and then pressed Submit signature could be told there was no connection, though the signal was fine. A second press worked.',
    'The page now sends the signature once more by itself when the first send gets no answer. The signer sees it go through.',
    'If the connection really is down, the page still says so, and Try again is now as tall as a fingertip.',
    'If the connection drops while a signature is being sent, the page says it may already be on file and to ask the office, and never that the link is dead.',
  ],
}

export default note
