import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9778',
  date: '2026-12-15',
  title: 'The Build desk distinguishes waiting jobs from weekly tasks',
  kind: 'fix',
  highlights: [
    'When the weekly list is empty and jobs are on hold, the Build desk says “No jobs need action this week.” Open “Waiting, with a reason” to see those jobs.',
  ],
}

export default note
