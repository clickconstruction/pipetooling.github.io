import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9096',
  date: '2026-11-30',
  title: 'Signing: a signed paper’s link says Thank you, not that the link is dead',
  kind: 'fix',
  highlights: [
    'Someone signed a paper and then opened their link again, or scanned the code a second time. The page said the link no longer works and to ask the office for a new one.',
    'The link now reads Thank you. It shows nothing of the paper, and nobody can sign it twice.',
    'A signature that was sent twice on a weak signal now lands on Thank you too.',
  ],
}

export default note
