import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9700',
  date: '2026-12-10',
  title: 'Deliveries: an arrived order lands in Unsorted by itself',
  kind: 'feature',
  highlights: [
    'When you press All of it is here on a load whose order number is the name of one order on Materials, that order’s parts land in the job’s Unsorted place. The sheet says how many lines landed.',
    'An order lands once, so a second load under the same number adds nothing.',
    'Every other load lands nothing at the press, and the office lands it from the bill as before.',
    'If the landing fails, the sheet says why. The arrival itself is still kept.',
  ],
}

export default note
