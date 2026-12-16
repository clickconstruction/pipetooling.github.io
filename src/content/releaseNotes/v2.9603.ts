import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9603',
  date: '2026-12-09',
  title: 'Margin report: the amount we are short by reads with its dollar sign',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
  highlights: [
    'On a general contractor\'s Margin report, the third tile says how far the margins are from the margin we aim for. Its amount read with no dollar sign, as in "short by 200.00".',
    'The amount now reads "$200.00", with the cents smaller, as every other amount on the report does.',
  ],
}

export default note
