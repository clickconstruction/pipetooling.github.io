import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9249',
  date: '2026-12-02',
  title: 'Permits: the skim waits a moment and then says its counts once',
  kind: 'fix',
  highlights: [
    'The three band counts over the skim no longer change by themselves a moment after the deck opens.',
    'The deck now draws once it has read our bid history with the names and the office the miles are measured from. Until then it says Reading the permits.',
    'An answer or an Undo does not bring the wait back. If the history cannot be read, the deck still draws, as before.',
  ],
}

export default note
