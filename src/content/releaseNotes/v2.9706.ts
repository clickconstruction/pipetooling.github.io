import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9706',
  date: '2026-12-11',
  title: 'Under the hood: a marked copy of a job photo can name the photo it was drawn on',
  kind: 'infra',
  highlights: [
    'Groundwork for drawing on a photo. A job photo’s row can now say which photo it is a marked copy of.',
    'The photo as taken is protected. It cannot be deleted while a marked copy still points at it.',
    'Nothing changes on any screen yet. The drawing screen comes next.',
  ],
}

export default note
