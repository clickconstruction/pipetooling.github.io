import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9086',
  date: '2026-11-30',
  title: 'Signing: a page whose link was replaced says so when you press Submit',
  kind: 'fix',
  highlights: [
    'Someone had a paper open to sign, and the office made a new link for it. Their Submit signature read "We couldn’t record that."',
    'The page now says the link no longer works and to ask the office for a new one, as it does when that link is opened fresh.',
  ],
}

export default note
