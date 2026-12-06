import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9406',
  date: '2026-12-06',
  title: 'View as: a read that fails no longer says there are no sample accounts',
  kind: 'fix',
  highlights: [
    'When the View as panel could not read the accounts, it said no sample accounts existed and told you to make them, under a raw error.',
    'It now says why the read failed in plain words and offers Read again. No role is called missing until the accounts are read.',
    'While the panel is still reading, each role says reading, not no sample yet.',
  ],
}

export default note
