import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9513',
  date: '2026-12-07',
  title: 'People: a person’s sheet no longer says No pay setup to someone who cannot see pay',
  kind: 'fix',
  highlights: [
    'A person’s sheet said No pay setup, with a Set up pay button, to anyone who cannot see pay. It said so even when the person had a pay setup.',
    'The sheet now says nothing about pay setup to a viewer without pay access.',
    'A viewer with pay access still sees No pay setup when a person truly has none.',
  ],
}

export default note
