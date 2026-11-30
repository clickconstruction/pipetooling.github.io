import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8973',
  date: '2026-11-29',
  title: 'Search: rows hidden on this device are not “No matches”',
  kind: 'fix',
  highlights: [
    'For a dev: when a search matches only ZZ test rows this device is hiding, the box says so and counts them.',
    'A press beside the line, Show ZZ test jobs, shows them. It is the Pipeline’s own switch.',
    'Every other role is unchanged: they have no ZZ test rows to show.',
  ],
}

export default note
