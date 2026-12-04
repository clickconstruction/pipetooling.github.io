import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9315',
  date: '2026-12-04',
  title: 'Dev seat: asking for the whole reply works from a session that was already open',
  kind: 'fix',
  highlights: [
    'After the bid read went short, an agent session that was already open could not ask for the whole reply. Its request arrived as a word and was read as not asked.',
    'The seat now reads the word too, so the whole reply comes back without reconnecting.',
  ],
}

export default note
