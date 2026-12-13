import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9727',
  date: '2026-12-13',
  title: 'Documents → Photos: a marked copy says marked and offers See it as taken',
  kind: 'feature',
  highlights: [
    'On Documents → Photos, the row of a photo someone drew on now says “marked” beside its source (punch list #497, PR 3, its second piece).',
    'Opened full size, the marked copy says “marked” beside its words. See it as taken, under it, opens the photo with no drawing.',
    'When the photo with no drawing is not on the list shown, it opens by itself, and a search that hid it is cleared.',
  ],
}

export default note
