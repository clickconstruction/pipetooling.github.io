import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9521',
  date: '2026-12-08',
  title: 'Builders: one job’s dollars count once across a site’s buildings and units',
  kind: 'fix',
  highlights: [
    'A city can file one job at a street address and again at each of its units or buildings, with the job’s value on every permit.',
    'Builders now counts that value once when the permits were filed on one day at one street address.',
    'Another street number, another day and another value still count apart.',
    'A few companies’ dollars read lower. The count of permits does not change, and the People side and Market read the same sums.',
  ],
}

export default note
