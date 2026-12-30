import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9957',
  date: '2026-12-30',
  title: 'Review plan discrepancies and possible extra costs by fixture',
  kind: 'feature',
  highlights: [
    'Astra compares each new count with the fixture schedule and installation details. Check the findings beside the page links.',
    'Choose Plan flags only in Counts or Flagged only in Robot Review. Flags never add a charge.',
  ],
}

export default note
