import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8961',
  date: '2026-11-29',
  title: 'Find by site also finds the papers for the address’s development',
  kind: 'fix',
  highlights: [
    'On Documents → Agreements, Find by site… now also lists the papers sent from a development’s page, when the address you pick is in that development. Before, it found only papers that named the address itself.',
    'The line over the list names the development after the address, so you can see why those papers are there.',
    'An address in no development finds what it found before.',
  ],
}

export default note
