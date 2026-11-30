import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8982',
  date: '2026-11-30',
  title: 'Send a paper: the window asks which words go when a copy holds older ones',
  kind: 'feature',
  highlights: [
    'When someone already holds an unsigned copy of a paper and its words have changed in the Contract library since, the email window now says so. Before, the old words went out again and nothing said it.',
    'Send today’s wording is the first button. It puts the library’s words on their copy and sends that copy.',
    'Send it as it went sends their copy with the words it had. A signed copy never changes.',
  ],
}

export default note
