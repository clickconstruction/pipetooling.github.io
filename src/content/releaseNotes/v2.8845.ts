import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8845',
  date: '2026-11-29',
  title: 'Contract library: each row’s presses say their paper, and Delete… stands apart',
  kind: 'fix',
  highlights: [
    'A screen reader now hears each row’s press with its paper, such as Edit Sample handbook. Before, every row read Edit.',
    'On a paper’s Edit form, Delete… now stands alone on the left and ends on three dots, since it asks before it deletes.',
    'Cancel and Save stand together on the right. Delete no longer sits between them.',
  ],
}

export default note
