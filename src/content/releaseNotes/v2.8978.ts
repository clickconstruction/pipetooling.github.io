import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8978',
  date: '2026-11-30',
  title: 'People: the page says it is loading while it reads what you can open',
  kind: 'fix',
  highlights: [
    'A link straight to a section of People that depends on your role, like a person’s HR file, now reads Loading what you can open… until the page knows. Before, a slow connection left the tabs with none lit and nothing under them.',
    'When that read fails, the page says why. A lost signal offers Retry and reads again by itself when the signal is back.',
    'A failed read no longer sends you to another section as if you had no access to the one you asked for.',
  ],
}

export default note
