import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8836',
  date: '2026-11-28',
  title: 'GC projects: the New here? walk no longer opens over a link to one view',
  kind: 'fix',
  highlights: [
    'A link to one view of GC projects, like Trade partners, used to open the New here? walk over it on a first visit. The walk is about the page’s first view, and it covered what the link was for.',
    'The walk now opens by itself only on a plain first visit to GC projects. After a link, it waits for that visit.',
    'New here? still opens the walk from any view.',
  ],
}

export default note
