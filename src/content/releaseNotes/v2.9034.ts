import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9034',
  date: '2026-11-29',
  title: 'Jobs → Subs: each row’s ⋯ says whose row it is, for a screen reader',
  kind: 'fix',
  highlights: [
    'On the view the Subs tab opens on, every row’s ⋯ button was named “More” alone.',
    'Each one now says the sub, or the stage, and the job it is for.',
    'Nothing drawn changes.',
  ],
}

export default note
