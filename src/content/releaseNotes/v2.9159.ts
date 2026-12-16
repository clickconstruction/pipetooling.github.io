import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9159',
  date: '2026-12-02',
  title: 'Lien desk Board: Show all on Lien released',
  kind: 'feature',
  highlights: [
    'Lien released keeps a lien for 90 days. The line under its chips now ends with Show all › when older releases are left off.',
    'Show all › lists every released lien. The last 90 days › goes back.',
    'The bin stays open for that door even when no lien was released in the last 90 days.',
  ],
}

export default note
