import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9218',
  date: '2026-12-02',
  title: 'The live site says which build it is',
  kind: 'infra',
  highlights: [
    'Nothing on the live site named the build it was. A developer could not tell whether a merged change had reached the site without hunting for it.',
    'Each release now writes a small file beside the app with its build and its time.',
    'One command reads it and says how many merged changes are not live yet, and whether one named change is.',
  ],
}

export default note
