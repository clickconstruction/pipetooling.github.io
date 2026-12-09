import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9569',
  date: '2026-12-09',
  title: 'Job window → Bill: the GC desk’s change orders on the job',
  kind: 'feature',
  highlights: [
    'A job we build as the GC now shows the owner’s change orders on its Bill tab, under *From the GC desk* (punch list #491).',
    'They sit right under *Change orders on this job*. Each row says where it stands and how many days it adds.',
    'A row there is to read. Press *GC desk ›* to open it on the GC desk. The job saves and closes first.',
    'These rows add nothing to the job’s price. Their price shows to the people who see the GC desk’s money.',
  ],
}

export default note
