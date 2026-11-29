import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8901',
  date: '2026-11-29',
  title: 'The code check before each release runs in two steps, and holds less memory',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'Before each release the app’s code is checked in two layers. One program used to hold both at once.',
    'Each layer now gets a program of its own, one after the other, so the most memory held at once falls by about a third.',
    'That leaves the release check room to grow with the app for months.',
  ],
}

export default note
