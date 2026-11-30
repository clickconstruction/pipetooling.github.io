import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9024',
  date: '2026-11-29',
  title: 'A customer’s page opened on the dark theme no longer shows a dark band at its foot',
  kind: 'fix',
  highlights: [
    'Customer pages are always light. Opened by someone signed in on the dark theme, a dark band showed under the page on a phone.',
    'The screen behind such a page is now light too.',
    'Nothing changes on the app’s own screens, or for a customer.',
  ],
}

export default note
