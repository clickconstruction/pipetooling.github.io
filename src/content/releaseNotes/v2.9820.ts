import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9820',
  date: '2026-12-15',
  title: 'Current teammate names in Checklist Review',
  kind: 'fix',
  highlights: [
    'If Review cannot refresh who a task is waiting on, it hides the old names beside tasks and people. Current names return when the next read succeeds.',
  ],
}

export default note
