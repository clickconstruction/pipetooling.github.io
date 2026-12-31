import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9814',
  date: '2026-12-15',
  title: 'Keep Undo and the new count in sync in Recent Reports',
  kind: 'fix',
  highlights: [
    'If Recent Reports cannot load the list or check which reports you opened, press Retry. The new count waits for both answers.',
    'Undo keeps your latest choice even if the first save takes a while or tries again.',
  ],
}
export default note
