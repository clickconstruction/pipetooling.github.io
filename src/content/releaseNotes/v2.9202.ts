import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9202',
  date: '2026-12-02',
  title: "Needs you: the signing codes' number counts every person the line names",
  kind: 'fix',
  highlights: [
    'On the Dashboard, the Signing code line under Needs you can name two groups: people who signed after you closed the code, and people who started and have not signed.',
    'Its number used to count only the first group, so a line that named two people could read 1. Now the number counts everyone the line names.',
    'The words on the line are unchanged.',
  ],
}

export default note
