import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9714',
  date: '2026-12-11',
  title: 'Job photos: a marked copy says marked in the job’s photos',
  kind: 'fix',
  highlights: [
    'In a job’s photos, a marked copy and its photo read the same words. Only the red lines in the small picture told them apart.',
    'The marked copy’s tile now says marked under its words.',
    'Typing marked in the search box finds the marked copies.',
  ],
}

export default note
