import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9883',
  date: '2026-12-24',
  title: 'The Overhead charts answer a thumb',
  kind: 'fix',
  highlights: [
    'On a phone, the Overhead pool chart picks a day by a tap or a drag, and ‹ and › step one day at a time.',
    'The picked day shows its total, its split and its biggest line under the chart. Each amount opens its lines.',
    'In a lens window, a tap on a week shows that week’s sum under the chart.',
    'The lens window fits a narrow phone without a sideways scroll.',
  ],
  roles: ['dev', 'master_technician'],
}

export default note
