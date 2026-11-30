import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8976',
  date: '2026-11-29',
  title: 'After signing: the page says a signed copy was emailed only when it was',
  kind: 'fix',
  highlights: [
    'When a signed copy goes to the signer by email, the thank-you page now says “We emailed you a signed copy.”',
    'When no copy goes, the page says nothing about one. A paper that is only a link has no copy to email.',
  ],
}

export default note
