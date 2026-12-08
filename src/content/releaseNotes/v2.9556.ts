import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9556',
  date: '2026-12-08',
  title: 'Change orders: the GC desk’s change orders join the list on a job and on a site',
  kind: 'feature',
  highlights: [
    'A job we build as the GC now shows the owner’s change orders in the same list as its own, under *From the GC desk* (punch list #491).',
    'They show on the job window’s Bill tab and in the Change orders look of the Development page. Each row says where it stands and how many days it adds.',
    'A row there is to read. Press *GC desk ›* to open it on the GC desk, where it is written and sent.',
    'The price shows to the people who see the GC desk’s money. The rest of the GC office sees the row without it.',
  ],
}

export default note
