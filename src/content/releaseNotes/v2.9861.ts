import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9861',
  date: '2026-12-21',
  title: 'The Send to strip takes less room',
  kind: 'feature',
  highlights: [
    'On Counts, Takeoffs, Pricing and Cover Letter, each GC and each version on the Send to strip now reads on one line when the row has room.',
    'A long version name is cut short with three dots. Hover it to read the whole name.',
    'Every press is where it was. The count of versions beside the GC is gone, since the versions sit right there.',
    'On a phone the strip is as it was.',
  ],
}

export default note
