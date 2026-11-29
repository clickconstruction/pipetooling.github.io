import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8883',
  date: '2026-11-29',
  title: 'Messages’ search fits a thumb on a phone',
  kind: 'fix',
  highlights: [
    'On a phone the search box in Messages is now tall enough for a thumb. Typing in it no longer zooms the page in.',
    'The round search press takes a thumb too. It looks the same.',
    'On an iPhone the box sometimes lost the words you typed. The zoom is the likely reason, so this should mend it.',
  ],
}

export default note
