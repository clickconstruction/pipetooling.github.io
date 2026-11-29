import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8859',
  date: '2026-11-29',
  title: 'A primary sees who pays when for their own jobs’ customers only',
  kind: 'fix',
  highlights: [
    'A primary’s job still shows its expected pay date, its pay calendar and its returned check warning.',
    'Behind that, a primary can now read pay speeds, promises and returned checks only for the customers and GCs of their own jobs.',
    'Nothing changes for the office: a dev, a master, an assistant and a controller read every customer as before.',
  ],
}

export default note
