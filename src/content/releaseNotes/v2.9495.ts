import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9495',
  date: '2026-12-07',
  title: 'Builders: one job’s dollars count once',
  kind: 'fix',
  highlights: [
    'Some cities write one job’s value on each of its permits. Builders added that value once for every permit.',
    'Now a company’s permits at one address with the same value count their dollars once.',
    'A company’s dollars, its share and its rank read lower where a job was filed in pieces. The count of permits does not change.',
    'The People side and Market’s box of who holds the work read the same sums.',
  ],
}

export default note
