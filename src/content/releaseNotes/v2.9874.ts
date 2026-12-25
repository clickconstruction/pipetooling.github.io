import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9874',
  date: '2026-12-24',
  title: 'Balances shows every fact on a phone',
  kind: 'fix',
  highlights: [
    'On a phone, a charge or a credit off any report now shows its date.',
    'A week with hours and no report shows its dates and its week number.',
    'An open week shows the paid meter once something was paid, and Pay to here under its balance.',
    'One line under the weeks says what Pay to here means, since a phone cannot hover.',
  ],
  roles: ['dev', 'master_technician', 'controller'],
}

export default note
