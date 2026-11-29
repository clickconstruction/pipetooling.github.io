import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8906',
  date: '2026-11-29',
  title: 'Schedule look: two jobs on one part of a site no longer read alike',
  kind: 'fix',
  highlights: [
    'On a site’s Schedule look, a card is headed by the part of the site and the stage.',
    'When two jobs on one part have the same stage, each of those cards now names its job too.',
    'Every other card keeps its short head.',
  ],
}

export default note
