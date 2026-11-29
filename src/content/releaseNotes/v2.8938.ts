import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8938',
  date: '2026-11-29',
  title: 'Tell the dev: a reason My email already gave you is not listed as trouble',
  kind: 'fix',
  highlights: [
    'When My email says why it cannot show your mail, a note to the dev no longer lists that as a call the server refused.',
    'A call the server refused with nothing said on the screen is still listed.',
  ],
}

export default note
