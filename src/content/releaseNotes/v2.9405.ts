import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9405',
  date: '2026-12-06',
  title: 'Settings: the View as address opens its panel on a cold load',
  kind: 'fix',
  highlights: [
    'Opening Settings by the View as address in a new tab could draw Settings with no panel, when the page was slow to learn who was signed in.',
    'The page now waits until it knows, then opens the panel.',
  ],
}

export default note
