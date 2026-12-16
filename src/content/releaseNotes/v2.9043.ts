import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9043',
  date: '2026-11-30',
  title: 'Documents: sort the Jobs list by address',
  kind: 'feature',
  highlights: [
    'Documents → Records → Jobs has a new choice under the search box: Sort, with Newest first and By address.',
    'By address puts each address as a heading with its jobs under it. One street stands together, in house number order.',
    'Two spellings of one place stand under one heading. A job with no address is not dropped: it stands last, under No address.',
    'When the list holds only the newest 200 jobs, the line over it says so.',
  ],
}

export default note
