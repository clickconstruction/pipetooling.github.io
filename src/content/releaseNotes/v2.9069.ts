import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9069',
  date: '2026-11-30',
  title: 'A person’s sheet on a phone: the Add a packet pick stays inside its row',
  kind: 'fix',
  highlights: [
    'On a phone, a packet with a long name pushed the Add a packet pick past the right edge of its row on a person’s Paperwork card.',
    'The pick now takes the row’s width at most and cuts a long name inside itself. At a desk nothing changes.',
  ],
}

export default note
