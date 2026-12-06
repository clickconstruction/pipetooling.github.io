import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9403',
  date: '2026-12-06',
  title: 'Agreements: a picked site no longer stands over every paper’s list',
  kind: 'fix',
  highlights: [
    'In Documents → Agreements, Find by site drew Papers for the site at once. For a few seconds the list under it was still every paper, with every paper’s count.',
    'Now the list says Loading until the site’s own papers are read. Clear the site does the same on the way back.',
  ],
}

export default note
